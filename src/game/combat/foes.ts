/**
 * The bestiary of the Hollow Crypt. Every foe is a small state machine whose
 * attacks always pass through a readable wind-up (pose, sound, glint) before
 * they can hurt, and always leave a window to strike back afterwards.
 */
import type { Renderer } from '../engine/core.ts';
import { moveBody, PHYS, type Body } from '../engine/physics.ts';
import type { Box, Light, World } from './types.ts';

export const FLASH = '#f6f1e6';
const BONE = ['#e7dfce', '#bdb39f', '#8f8676'] as const;
const DUST = ['#50515f', '#3c3d4c', '#6a6976'] as const;
const FEATHER = ['#14151d', '#352a47', '#2e2f3c'] as const;
const STRAW = ['#c5a46d', '#97794a', '#e3c891'] as const;
const EMBER = ['#fde3a0', '#f6b462', '#e88b42'] as const;
const GLINT = ['#c45a47', '#f6b462'] as const;
/** Tint for a crow about to dive. */
const WARN = '#c45a47';

export type { FoeKind } from '../world/types.ts';
import type { FoeKind } from '../world/types.ts';

/** Seconds into a skeleton's rise when its bones (frame two of three) can be struck. */
const RISE_HITTABLE = 0.35;
/** The longest charge: long enough to cross the whole chamber, so it always ends against a wall. */
const CHARGE_MAX = 2.6;

export abstract class Foe {
  abstract readonly kind: FoeKind;
  /** Feet position: x is the centre, y the bottom. */
  x: number;
  y: number;
  hp: number;
  readonly maxHp: number;
  facing = -1;
  state: string;
  /** Seconds spent in the current state. */
  t = 0;
  flash = 0;
  /** Defeated: no longer hittable or harmful. */
  dead = false;
  /** Finished its death animation: removed from the world. */
  gone = false;
  /** Damage dealt by this foe's attack. */
  damage = 1;
  protected readonly phase = Math.random() * 10;

  constructor(x: number, y: number, hp: number, state: string) {
    this.x = x;
    this.y = y;
    this.hp = hp;
    this.maxHp = hp;
    this.state = state;
  }

  protected set(state: string): void {
    this.state = state;
    this.t = 0;
  }

  get isBoss(): boolean {
    return false;
  }

  abstract hurtbox(): Box | null;
  /** The live part of an attack, if one is happening this frame. */
  attackBox(): Box | null {
    return null;
  }
  abstract update(dt: number, w: World): void;
  abstract draw(r: Renderer, camX: number, camY: number, time: number): void;
  /** Applies a hit from the player; `dir` is the direction it pushes. Returns whether it landed. */
  abstract hit(dmg: number, dir: number, w: World): boolean;
  lights(_out: Light[]): void {}

  protected sprite(r: Renderer, key: string, camX: number, camY: number, alpha = 1): void {
    const flip = this.facing < 0;
    r.drawFeet(key, this.x - camX, this.y - camY + 1, flip, alpha);
    if (this.flash > 0) r.drawFeet(key, this.x - camX, this.y - camY + 1, flip, Math.min(1, this.flash * 9) * alpha, FLASH);
  }
}

/** Walking foes share gravity and ledge-aware movement. */
export function walk(b: Body, dt: number, w: World): void {
  if (b.vx !== 0) {
    // Never step (or get knocked) off a ledge or into a wall.
    const ahead = b.x + b.w / 2 + Math.sign(b.vx) * (b.w / 2 + 2);
    if (!w.groundAt(ahead, b.y + b.h + 2) || w.solidAt(ahead, b.y + b.h - 10)) b.vx = 0;
  }
  b.vy = Math.min(PHYS.maxFall, b.vy + PHYS.gravity * dt);
  moveBody(b, dt, w.map);
}

// ── Restless Skeleton ─────────────────────────────────────────────────────
// Sleeps as a pile of bones and pulls itself together when you come near.
// One telegraphed lunge: the blade rises and glints, then falls.
export class Skeleton extends Foe {
  readonly kind = 'skeleton';
  private b: Body;
  private home: number;
  private cooldown = 0;
  private lost = 0;
  private stride = 0;
  /** Seconds until it can be staggered again. */
  private poise = 0;

  constructor(x: number, y: number, dormant = true) {
    super(x, y, 3, dormant ? 'dormant' : 'patrol');
    this.b = { x: x - 5, y: y - 24, w: 10, h: 24, vx: 0, vy: 0, grounded: true };
    this.home = x;
    this.facing = Math.random() < 0.5 ? -1 : 1;
  }

  hurtbox(): Box | null {
    // Once the bones start knitting together (the second frame of the rise) they can be struck.
    if (this.dead || this.state === 'dormant' || (this.state === 'rise' && this.t < RISE_HITTABLE)) return null;
    return { x: this.b.x - 1, y: this.b.y + 2, w: this.b.w + 2, h: this.b.h - 2 };
  }

  attackBox(): Box | null {
    if (this.state !== 'strike' || this.t > 0.16) return null;
    // The thrust's drawn tip is 12px from the spine; the box ends just past it.
    return { x: this.facing > 0 ? this.x + 1 : this.x - 15, y: this.y - 20, w: 14, h: 16 };
  }

  update(dt: number, w: World): void {
    this.t += dt;
    if (this.flash > 0) this.flash -= dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.poise = Math.max(0, this.poise - dt);
    const p = w.player;
    const dx = p.x + p.w / 2 - this.x;
    const dy = p.y + p.h - this.y;
    const sees = w.playerActive && Math.abs(dx) < 120 && Math.abs(dy) < 48;
    const b = this.b;
    let speed = 0;
    switch (this.state) {
      case 'dormant':
        if (w.playerActive && Math.abs(dx) < 80 && Math.abs(dy) < 48) {
          this.set('rise');
          this.facing = dx > 0 ? 1 : -1;
          w.sfx('rattle');
          w.burst(this.x, this.y - 3, 6, DUST, 30, 1);
        }
        break;
      case 'rise':
        if (this.t > 0.9) this.set('chase');
        break;
      case 'patrol':
        speed = 16;
        if (Math.abs(this.x - this.home) > 40 && Math.sign(this.x - this.home) === this.facing) this.facing = -this.facing;
        if (sees) this.set('chase');
        break;
      case 'chase':
        this.facing = dx > 0 ? 1 : -1;
        this.lost = sees ? 0 : this.lost + dt;
        if (this.lost > 2.5) this.set('patrol');
        if (Math.abs(dx) > 20) speed = 34;
        if (Math.abs(dx) < 30 && Math.abs(dy) < 26 && this.cooldown <= 0 && w.playerActive) {
          this.set('windup');
          w.sfx('rattle');
        }
        break;
      case 'windup':
        if (this.t > 0.5) {
          this.set('strike');
          w.sfx('swing');
        }
        break;
      case 'strike':
        if (this.t < 0.12) b.vx = this.facing * 140;
        if (this.t > 0.24) this.set('recover');
        break;
      case 'recover':
        if (this.t > 0.6) {
          this.cooldown = 0.8;
          this.set('chase');
        }
        break;
      case 'hurt':
        if (this.t > 0.3) this.set('chase');
        break;
      case 'dying':
        if (this.t > 3.6) this.gone = true;
        break;
    }
    if (speed > 0) {
      const ahead = this.x + this.facing * 8;
      if (!w.groundAt(ahead, this.y + 2) || w.solidAt(ahead, this.y - 12)) {
        if (this.state === 'patrol') this.facing = -this.facing;
        speed = 0;
      }
      b.vx = this.facing * speed;
    } else if (this.state === 'strike' || this.state === 'hurt' || this.state === 'recover' || this.state === 'dying') {
      if (this.state !== 'strike' || this.t >= 0.12) b.vx *= Math.max(0, 1 - 9 * dt);
    } else b.vx = 0;
    walk(b, dt, w);
    this.x = b.x + b.w / 2;
    this.y = b.y + b.h;
    this.stride += Math.abs(b.vx) * dt;
  }

  hit(dmg: number, dir: number, w: World): boolean {
    if (!this.hurtbox()) return false;
    this.hp -= dmg;
    this.flash = 0.12;
    if (this.hp <= 0) {
      this.dead = true;
      this.set('dying');
      this.b.vx = dir * 60;
      w.sfx('bones');
      w.burst(this.x, this.y - 14, 10, BONE, 90, 4, 0.9);
      w.drop(this.x, this.y - 10, 3 + Math.floor(Math.random() * 3), 0.25);
      return true;
    }
    w.burst(this.x - dir * 2, this.y - 14, 4, BONE, 70, 4, 0.6);
    // Once its blade is raised it is committed and will not flinch, and it only
    // staggers now and then, so mashing gets answered with a lunge. Struck while
    // still pulling itself together, it keeps rising.
    if (this.state !== 'strike' && this.state !== 'windup' && this.state !== 'rise' && this.poise <= 0) {
      this.set('hurt');
      this.b.vx = dir * 110;
      this.facing = -dir;
      this.poise = 0.9;
    }
    return true;
  }

  draw(r: Renderer, camX: number, camY: number, time: number): void {
    let key: string;
    switch (this.state) {
      case 'dormant':
        key = 'skel.death.2';
        break;
      case 'rise':
        key = this.t < 0.35 ? 'skel.death.2' : this.t < 0.65 ? 'skel.death.1' : 'skel.death.0';
        break;
      case 'windup':
        key = 'skel.windup.0';
        break;
      case 'strike':
        key = 'skel.strike.0';
        break;
      case 'recover':
        key = 'skel.strike.1';
        break;
      case 'hurt':
        key = 'skel.hurt.0';
        break;
      case 'dying':
        key = `skel.death.${this.t < 0.15 ? 0 : this.t < 0.35 ? 1 : 2}`;
        break;
      default:
        key = Math.abs(this.b.vx) > 1 ? `skel.walk.${Math.floor(this.stride / 6) % 4}` : `skel.idle.${Math.floor(time * 2 + this.phase) % 2}`;
    }
    const alpha = this.state === 'dying' && this.t > 2.9 ? Math.max(0, 1 - (this.t - 2.9) / 0.7) : 1;
    this.sprite(r, key, camX, camY, alpha);
  }

  lights(out: Light[]): void {
    if (this.dead) return;
    // Ember eyes keep it readable in the dark; the raised blade flares.
    out.push([this.x + this.facing, this.y - 18, this.state === 'windup' ? 28 : 20, this.state === 'dormant' ? 0.3 : 0.6]);
  }
}

// ── Cursed Crow ───────────────────────────────────────────────────────────
// Circles above, hangs still and shrieks, then dives in a straight line at
// where you stood. One hit brings it down.
export class Crow extends Foe {
  readonly kind = 'crow';
  private vx = 0;
  private vy = 0;
  private side = 1;
  private wait = 1.4;
  private flap = 0;
  private readonly x0: number;
  private readonly x1: number;

  constructor(x: number, y: number, x0: number, x1: number) {
    super(x, y, 1, 'perch');
    this.x0 = x0;
    this.x1 = x1;
    this.wait = 1.2 + Math.random();
  }

  hurtbox(): Box | null {
    if (this.dead) return null;
    return { x: this.x - 7, y: this.y - 11, w: 14, h: 11 };
  }

  attackBox(): Box | null {
    return this.state === 'dive' ? { x: this.x - 5, y: this.y - 9, w: 10, h: 8 } : null;
  }

  update(dt: number, w: World): void {
    this.t += dt;
    if (this.flash > 0) this.flash -= dt;
    const p = w.player;
    const px = p.x + p.w / 2;
    const dx = px - this.x;
    const dy = p.y + p.h / 2 - (this.y - 6);
    switch (this.state) {
      case 'perch':
        this.facing = dx > 0 ? 1 : -1;
        if (w.playerActive && Math.abs(dx) < 92 && dy > -24 && dy < 140) {
          this.set('takeoff');
          this.side = dx > 0 ? -1 : 1;
          w.sfx('caw');
        }
        break;
      case 'takeoff':
        this.vy = -75;
        this.vx = this.side * 30;
        if (this.t > 0.4) this.set('hover');
        break;
      case 'hover': {
        const hx = Math.max(this.x0, Math.min(this.x1, px + this.side * 44));
        const hy = p.y - 46 + Math.sin(w.time * 3 + this.phase) * 6;
        const k = Math.min(1, dt * 4);
        this.vx += ((hx - this.x) * 2.6 - this.vx) * k;
        this.vy += ((hy - this.y) * 2.6 - this.vy) * k;
        this.facing = dx > 0 ? 1 : -1;
        if (this.t > this.wait && w.playerActive) {
          this.set('telegraph');
          w.sfx('caw');
          w.burst(this.x + this.facing * 4, this.y - 8, 4, GLINT, 35, 3, 0.35);
        }
        break;
      }
      case 'telegraph':
        this.vx *= Math.max(0, 1 - 8 * dt);
        this.vy *= Math.max(0, 1 - 8 * dt);
        this.facing = dx > 0 ? 1 : -1;
        if (this.t > 0.5) {
          const ax = px - this.x;
          const ay = p.y + p.h - 4 - this.y;
          const len = Math.hypot(ax, ay) || 1;
          this.vx = (ax / len) * 185;
          this.vy = (ay / len) * 185;
          this.facing = this.vx > 0 ? 1 : -1;
          this.set('dive');
        }
        break;
      case 'dive':
        if (this.t > 0.9 || w.solidAt(this.x, this.y + 1) || w.solidAt(this.x + this.facing * 7, this.y - 6)) {
          this.set('recover');
          this.vx *= 0.25;
          this.vy = -70;
          if (w.solidAt(this.x, this.y + 1)) w.burst(this.x, this.y, 4, DUST, 30, 1);
        }
        break;
      case 'recover':
        this.vy += (-45 - this.vy) * Math.min(1, dt * 3);
        this.vx *= Math.max(0, 1 - 2 * dt);
        if (this.t > 0.75) {
          this.set('hover');
          this.wait = 1.1 + Math.random() * 1.1;
          this.side = Math.random() < 0.5 ? -1 : 1;
        }
        break;
      case 'dying':
        this.vy = Math.min(260, this.vy + 520 * dt);
        if (w.solidAt(this.x, this.y + 1)) {
          this.vy = 0;
          this.vx = 0;
        }
        if (this.t > 1.4) this.gone = true;
        break;
    }
    if (this.state !== 'perch') {
      this.x = Math.max(this.x0 - 40, Math.min(this.x1 + 40, this.x + this.vx * dt));
      this.y = Math.max(28, this.y + this.vy * dt);
      if (this.state !== 'dying' && this.state !== 'dive') {
        // Never drift into the floor.
        while (this.y > 20 && w.solidAt(this.x, this.y)) this.y -= 1;
      }
    }
    this.flap += dt * (this.state === 'telegraph' ? 22 : this.state === 'takeoff' ? 16 : 10);
  }

  hit(dmg: number, dir: number, w: World): boolean {
    if (this.dead) return false;
    this.hp -= dmg;
    this.flash = 0.12;
    this.dead = true;
    this.set('dying');
    this.vx = dir * 70;
    this.vy = -60;
    w.sfx('caw');
    w.burst(this.x, this.y - 6, 9, FEATHER, 70, 1, 1.1);
    w.drop(this.x, this.y - 6, 1 + Math.floor(Math.random() * 2), 0.1);
    return true;
  }

  draw(r: Renderer, camX: number, camY: number, time: number): void {
    let key: string;
    if (this.state === 'perch') key = `crow.perch.${Math.floor(time * 0.6 + this.phase) % 2}`;
    else if (this.state === 'dive') key = 'crow.dive.0';
    else if (this.state === 'dying') key = 'crow.hurt.0';
    else key = `crow.fly.${Math.floor(this.flap) % 4}`;
    const alpha = this.state === 'dying' && this.t > 1 ? Math.max(0, 1 - (this.t - 1) / 0.4) : 1;
    this.sprite(r, key, camX, camY, alpha);
    // About to dive: it pulses ember-red so the warning reads even in the dark.
    if (this.state === 'telegraph') r.drawFeet(key, this.x - camX, this.y - camY + 1, this.facing < 0, 0.3 + 0.3 * Math.sin(this.t * 28), WARN);
  }

  lights(out: Light[]): void {
    if (!this.dead) out.push([this.x, this.y - 6, this.state === 'telegraph' ? 26 : this.state === 'perch' ? 12 : 18, this.state === 'perch' ? 0.35 : 0.6]);
  }
}

// ── The Forgotten Guardian ────────────────────────────────────────────────
// Three attacks, each with its own wind-up and its own opening:
//   overhead slam   sword rises (0.75s) → slam → long recovery beside you
//   charge          drops low, core flares → runs the arena → staggers on the wall
//   sweep           crouch → low lunge (jump it) → brief recovery; its answer
//                   to anyone hugging its shins
// Below half health it roars (throwing you back, untouchable while it does),
// moves faster and its slam sends shockwaves.
export class Guardian extends Foe {
  readonly kind = 'guardian';
  private b: Body;
  phase2 = false;
  private stride = 0;
  private stepT = 0;
  private last: string[] = [];
  /** Called once when the death animation settles. */
  onDefeat: (() => void) | null = null;
  private settled = false;
  /** The visitor prefers reduced motion: no shudder on the wind-ups. */
  private still = false;

  constructor(x: number, y: number, defeated = false) {
    super(x, y, 24, defeated ? 'defeated' : 'dormant');
    this.b = { x: x - 11, y: y - 44, w: 22, h: 44, vx: 0, vy: 0, grounded: true };
    this.facing = -1;
    if (defeated) {
      this.dead = true;
      this.hp = 0;
    }
  }

  get isBoss(): boolean {
    return true;
  }

  protected override set(state: string): void {
    super.set(state);
    // The slam and the charge are heavy blows; the sweep is a quick cut.
    this.damage = state === 'sweep' ? 1 : 2;
  }

  get awake(): boolean {
    return this.state !== 'dormant' && this.state !== 'defeated';
  }

  wake(): void {
    if (this.state === 'dormant') this.set('rise');
  }

  hurtbox(): Box | null {
    if (this.dead || this.state === 'dormant' || this.state === 'rise') return null;
    return { x: this.b.x, y: this.b.y + 4, w: this.b.w, h: this.b.h - 4 };
  }

  attackBox(): Box | null {
    const f = this.facing;
    // Each box ends where the drawn sword does (its tip is 31-32px from the spine),
    // plus a few pixels for the slam's burst of dust where the blade bites.
    if (this.state === 'slam' && this.t < 0.14) return { x: f > 0 ? this.x + 2 : this.x - 35, y: this.y - 36, w: 33, h: 36 };
    if (this.state === 'charge') return { x: f > 0 ? this.x - 10 : this.x - 34, y: this.y - 42, w: 44, h: 34 };
    if (this.state === 'sweep' && this.t < 0.16) return { x: f > 0 ? this.x + 2 : this.x - 34, y: this.y - 30, w: 32, h: 24 };
    return null;
  }

  private choose(w: World): void {
    const p = w.player;
    const dx = p.x + p.w / 2 - this.x;
    const dist = Math.abs(dx);
    this.facing = dx > 0 ? 1 : -1;
    let next: string;
    if (dist > 120) next = Math.random() < 0.6 ? 'chargeWind' : 'walk';
    else if (dist < 44 && Math.random() < (this.phase2 ? 0.55 : 0.4)) next = 'sweepWind';
    else if (dist < 70) next = this.phase2 && Math.random() < 0.3 ? 'sweepWind' : 'slamWind';
    else next = ['walk', 'slamWind', 'chargeWind'][Math.floor(Math.random() * 3)];
    // Never the same attack three times running.
    if (this.last.length >= 2 && this.last[0] === next && this.last[1] === next) next = next === 'chargeWind' ? 'slamWind' : 'chargeWind';
    this.last.unshift(next);
    this.last.length = Math.min(this.last.length, 2);
    this.set(next);
    if (next === 'chargeWind' || next === 'slamWind') w.sfx('roar');
  }

  update(dt: number, w: World): void {
    this.t += dt;
    if (this.flash > 0) this.flash -= dt;
    this.still = w.reduced;
    const b = this.b;
    const tempo = this.phase2 ? 0.78 : 1;
    const p = w.player;
    const dx = p.x + p.w / 2 - this.x;
    let vx = 0;
    switch (this.state) {
      case 'dormant':
      case 'defeated':
        break;
      case 'rise':
        if (this.t < 0.05) w.shake(0.3);
        if (this.t > 1.5) this.set('idle');
        break;
      case 'idle':
        this.facing = dx > 0 ? 1 : -1;
        if (this.t > 0.55 * tempo && w.playerActive) this.choose(w);
        break;
      case 'walk':
        this.facing = dx > 0 ? 1 : -1;
        vx = this.facing * (this.phase2 ? 36 : 27);
        this.stepT += dt;
        if (this.stepT > 0.5) {
          this.stepT = 0;
          w.shake(0.05);
          w.sfx('thud');
        }
        if (Math.abs(dx) < 66 || this.t > 1.8) this.choose(w);
        break;
      case 'slamWind':
        if (this.t > 0.75 * tempo) {
          this.set('slam');
          const tipX = this.x + this.facing * 32;
          w.shake(0.55);
          w.sfx('slam');
          w.burst(tipX, this.y - 2, 14, DUST, 90, 1, 0.8);
          w.burst(tipX, this.y - 4, 8, EMBER, 120, 3, 0.5);
          if (this.phase2) {
            w.shock(tipX, this.y, 1);
            w.shock(tipX, this.y, -1);
          }
        }
        break;
      case 'slam':
        if (this.t > 0.16) this.set('slamRecover');
        break;
      case 'slamRecover':
        if (this.t > 1.05 * (this.phase2 ? 0.85 : 1)) this.set('idle');
        break;
      case 'chargeWind':
        if (this.t > 0.7 * tempo) {
          this.set('charge');
          w.sfx('dash');
        }
        if (Math.random() < dt * 20) w.burst(this.x + this.facing * 30, this.y - 30, 1, EMBER, 20, 3, 0.4);
        break;
      case 'charge':
        // It runs until the wall stops it, so slipping past always earns the stagger.
        vx = this.facing * (this.phase2 ? 235 : 215);
        if (Math.random() < dt * 30) w.burst(this.x - this.facing * 8, this.y - 2, 1, DUST, 30, 1, 0.5);
        if (this.t > CHARGE_MAX) this.set('chargeRecover');
        break;
      case 'chargeRecover':
        if (this.t > 0.5) this.set('idle');
        break;
      case 'sweepWind':
        if (this.t > 0.55 * tempo) {
          this.set('sweep');
          w.sfx('swing');
        }
        break;
      case 'sweep':
        vx = this.t < 0.12 ? this.facing * 160 : 0;
        if (this.t > 0.22) this.set('sweepRecover');
        break;
      case 'sweepRecover':
        if (this.t > 0.6) this.set('idle');
        break;
      case 'stagger':
        if (this.t > 1.6) this.set('idle');
        break;
      case 'roar':
        if (this.t > 1.1) this.set('idle');
        break;
      case 'dying':
        if (Math.random() < dt * 25) w.burst(this.x + (Math.random() - 0.5) * 20, this.y - 10 - Math.random() * 30, 1, EMBER, 30, 3, 0.8);
        if (this.t > 1.7 && !this.settled) {
          this.settled = true;
          w.shake(0.6);
          w.sfx('slam');
          w.burst(this.x, this.y - 6, 22, DUST, 110, 4, 1);
          this.onDefeat?.();
        }
        if (this.t > 1.7) this.state = 'defeated';
        break;
    }
    b.vx = vx;
    const before = b.x;
    walk(b, dt, w);
    if (this.state === 'charge' && this.t > 0.08 && Math.abs(b.x - before) < Math.abs(vx) * dt * 0.5) {
      // Ran into the wall: the opening the charge was hiding.
      this.set('stagger');
      w.shake(0.6);
      w.stop(0.08);
      w.sfx('slam');
      w.burst(this.x + this.facing * 14, this.y - 26, 12, DUST, 90, 4, 0.8);
    }
    this.x = b.x + b.w / 2;
    this.y = b.y + b.h;
    this.stride += Math.abs(b.x - before);
  }

  hit(dmg: number, _dir: number, w: World): boolean {
    if (!this.hurtbox()) return false;
    if (this.state === 'roar') {
      // Blows glance off while it roars.
      w.burst(this.x, this.y - 30, 3, EMBER, 60, 3, 0.3);
      return false;
    }
    this.hp = Math.max(0, this.hp - dmg);
    this.flash = 0.1;
    w.burst(this.x, this.y - 26, 5, EMBER, 80, 3, 0.4);
    if (this.hp <= 0) {
      this.dead = true;
      this.set('dying');
      w.stop(0.2);
      w.shake(0.7);
      w.sfx('roar');
      w.drop(this.x, this.y - 30, 30, 1);
      return true;
    }
    if (!this.phase2 && this.hp <= this.maxHp / 2) {
      this.phase2 = true;
      this.set('roar');
      w.shove(this.x, 220);
      w.shake(0.5);
      w.sfx('roar');
      w.burst(this.x, this.y - 30, 16, EMBER, 140, 3, 0.7);
    }
    return true;
  }

  draw(r: Renderer, camX: number, camY: number, time: number): void {
    let key: string;
    switch (this.state) {
      case 'dormant':
        key = 'guard.death.0';
        break;
      case 'rise':
        key = this.t < 0.8 ? 'guard.death.0' : 'guard.idle.0';
        break;
      case 'walk':
        key = `guard.walk.${Math.floor(this.stride / 12) % 2}`;
        break;
      case 'slamWind':
      case 'roar':
        key = 'guard.raise.0';
        break;
      case 'slam':
      case 'slamRecover':
        key = 'guard.slam.0';
        break;
      case 'chargeWind':
      case 'sweepWind':
        key = 'guard.crouch.0';
        break;
      case 'charge':
      case 'sweep':
        key = 'guard.charge.0';
        break;
      case 'stagger':
        key = 'guard.stagger.0';
        break;
      case 'dying':
        key = 'guard.death.0';
        break;
      case 'defeated':
        key = 'guard.death.1';
        break;
      default:
        key = `guard.idle.${Math.floor(time * 1.5) % 2}`;
    }
    // A wind-up shudders so it reads even in a busy moment (its glow and roar carry it under reduced motion).
    const shudder = !this.still && (this.state === 'slamWind' || this.state === 'chargeWind') && this.t > 0.35 ? Math.round(Math.sin(time * 60)) : 0;
    this.x += shudder;
    this.sprite(r, key, camX, camY);
    this.x -= shudder;
  }

  lights(out: Light[]): void {
    if (this.state === 'defeated') return;
    const hot = this.state === 'slamWind' || this.state === 'chargeWind' || this.state === 'sweepWind' || this.state === 'roar';
    out.push([this.x + this.facing, this.y - 30, hot ? 40 : this.phase2 ? 30 : 24, hot ? 0.9 : 0.6]);
  }
}

// ── Training dummy ────────────────────────────────────────────────────────
// A straw post that can take any number of hits: somewhere safe to try the blade.
export class Dummy extends Foe {
  readonly kind = 'dummy';
  private wobble = 0;
  private dir = 1;

  constructor(x: number, y: number) {
    super(x, y, 9999, 'idle');
  }

  hurtbox(): Box {
    return { x: this.x - 7, y: this.y - 28, w: 14, h: 28 };
  }

  update(dt: number): void {
    this.t += dt;
    if (this.flash > 0) this.flash -= dt;
    this.wobble = Math.max(0, this.wobble - dt);
  }

  hit(_dmg: number, dir: number, w: World): boolean {
    this.flash = 0.1;
    this.wobble = 0.32;
    this.dir = dir;
    w.burst(this.x, this.y - 15, 6, STRAW, 70, 1, 0.7);
    return true;
  }

  draw(r: Renderer, camX: number, camY: number): void {
    const f = this.wobble > 0.16 ? (this.dir > 0 ? 1 : 2) : this.wobble > 0.04 ? (this.dir > 0 ? 2 : 1) : 0;
    r.drawFeet(`prop.dummy.${f}`, this.x - camX, this.y - camY + 1);
    if (this.flash > 0) r.drawFeet(`prop.dummy.${f}`, this.x - camX, this.y - camY + 1, false, Math.min(1, this.flash * 9), FLASH);
  }
}
