/**
 * The Corrupted Royal Order — 4 completely original knight enemies for Aurelheim:
 *   1. RoyalSwordsman  Primary knight: patrols, cautiously advances, telegraphed slash, brief defensive guard-step.
 *   2. RoyalSentinel   Heavy tower-shield bearer: blocks frontal blows, slow march, telegraphed shield bash, clear vulnerable recovery.
 *   3. DawnArcher      Light-armored ranged scout: keeps distance, visibly telegraphed high-contrast arrows, nimble backstep when approached.
 *   4. GildedChampion  Elite ivory-and-gold palace knight: disciplined 2-hit golden combo, guard stance, fair punish window.
 *
 * Restrained corruption clues: subtle crimson visor eyes, unwavering loyalist whispers,
 * and faint crimson shimmer on select defeats.
 */
import type { Renderer } from '../engine/core.ts';
import { type Body } from '../engine/physics.ts';
import { Foe, walk } from '../combat/foes.ts';
import type { Box, World } from '../combat/types.ts';

const GOLD_SPARK = ['#fff5d4', '#ebd07e', '#d4af58'] as const;
const STEEL_SPARK = ['#ecf2f6', '#cbd5dd', '#a7b3bd'] as const;
const CRIMSON_MIST = ['#a51f32', '#d43248', '#ff5c6e'] as const;
const DUST = ['#e8e3d1', '#c6bfa9', '#a09884'] as const;

const LOYAL_LINES = [
  'His Majesty brings peace.',
  'Doubt is corruption.',
  'Only the Crown endures.',
  'There is no darkness here.',
] as const;

let barkIdx = 0;
function nextLoyalLine(): string {
  return LOYAL_LINES[barkIdx++ % LOYAL_LINES.length];
}

// ── 1. Royal Swordsman ────────────────────────────────────────────────────
export class RoyalSwordsman extends Foe {
  readonly kind = 'rsword' as const;
  private b: Body;
  private home: number;
  private cooldown = 0;
  private guardCd = 0;
  private lost = 0;
  private stride = 0;
  private poise = 0;
  private spoke = false;

  constructor(x: number, y: number) {
    super(x, y, 4, 'patrol');
    this.b = { x: x - 5, y: y - 24, w: 10, h: 24, vx: 0, vy: 0, grounded: true };
    this.home = x;
    this.facing = -1;
  }

  hurtbox(): Box | null {
    if (this.dead) return null;
    return { x: this.b.x - 1, y: this.b.y + 2, w: this.b.w + 2, h: this.b.h - 2 };
  }

  attackBox(): Box | null {
    if (this.state !== 'strike' || this.t > 0.16) return null;
    return { x: this.facing > 0 ? this.x + 2 : this.x - 18, y: this.y - 22, w: 16, h: 16 };
  }

  update(dt: number, w: World): void {
    this.t += dt;
    if (this.flash > 0) this.flash -= dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.guardCd = Math.max(0, this.guardCd - dt);
    this.poise = Math.max(0, this.poise - dt);

    const p = w.player;
    const dx = p.x + p.w / 2 - this.x;
    const dy = p.y + p.h - this.y;
    const dist = Math.abs(dx);
    const sees = w.playerActive && dist < 130 && Math.abs(dy) < 52;
    const b = this.b;
    let speed = 0;

    switch (this.state) {
      case 'patrol':
        speed = 20;
        if (Math.abs(this.x - this.home) > 46 && Math.sign(this.x - this.home) === this.facing) this.facing = -this.facing;
        if (sees) {
          this.set('approach');
          this.facing = dx > 0 ? 1 : -1;
        }
        break;
      case 'approach':
        this.facing = dx > 0 ? 1 : -1;
        this.lost = sees ? 0 : this.lost + dt;
        if (this.lost > 2.8) this.set('patrol');
        if (dist > 26) speed = 38;
        if (dist < 34 && Math.abs(dy) < 28 && this.cooldown <= 0 && w.playerActive) {
          this.set('windup');
          w.sfx('metal');
          w.burst(this.x + this.facing * 4, this.y - 24, 3, GOLD_SPARK, 40, 3, 0.25);
        }
        break;
      case 'guard':
        // Disciplined brief defensive back-step with raised sword
        b.vx = -this.facing * 45;
        if (this.t > 0.38) {
          this.guardCd = 2.4;
          this.set('approach');
        }
        break;
      case 'windup':
        if (this.t > 0.48) {
          this.set('strike');
          w.sfx('swing');
        }
        break;
      case 'strike':
        if (this.t < 0.12) b.vx = this.facing * 135;
        if (this.t > 0.24) this.set('recover');
        break;
      case 'recover':
        if (this.t > 0.62) {
          this.cooldown = 0.72;
          this.set('approach');
        }
        break;
      case 'hurt':
        if (this.t > 0.28) {
          if (this.guardCd <= 0 && dist < 44) this.set('guard');
          else this.set('approach');
        }
        break;
      case 'dying':
        if (this.t > 2.4) this.gone = true;
        break;
    }

    if (speed > 0) {
      const ahead = this.x + this.facing * 9;
      if (!w.groundAt(ahead, this.y + 2) || w.solidAt(ahead, this.y - 12)) {
        if (this.state === 'patrol') this.facing = -this.facing;
        speed = 0;
      }
      b.vx = this.facing * speed;
    } else if (this.state === 'strike' || this.state === 'hurt' || this.state === 'recover' || this.state === 'dying') {
      if (this.state !== 'strike' || this.t >= 0.12) b.vx *= Math.max(0, 1 - 9 * dt);
    } else if (this.state !== 'guard') {
      b.vx = 0;
    }

    walk(b, dt, w);
    this.x = b.x + b.w / 2;
    this.y = b.y + b.h;
    this.stride += Math.abs(b.vx) * dt;
  }

  hit(dmg: number, dir: number, w: World): boolean {
    if (!this.hurtbox()) return false;
    // Brief defensive parry if struck from the front during guard stance
    if (this.state === 'guard' && dir === -this.facing) {
      w.sfx('clang');
      w.burst(this.x + this.facing * 8, this.y - 14, 6, STEEL_SPARK, 90, 3, 0.3);
      this.b.vx = dir * 55;
      return false;
    }
    this.hp -= dmg;
    this.flash = 0.11;
    if (this.hp <= 0) {
      this.dead = true;
      this.set('dying');
      this.b.vx = dir * 55;
      w.sfx('hit');
      w.burst(this.x, this.y - 14, 7, STEEL_SPARK, 85, 3, 0.55);
      // Restrained crimson dissipation shimmer hinting at hidden manipulation
      w.burst(this.x, this.y - 16, 4, CRIMSON_MIST, 45, 3, 0.65);
      if (!this.spoke) {
        this.spoke = true;
        w.bark?.(this.x, this.y - 30, nextLoyalLine());
      }
      w.drop(this.x, this.y - 10, 3, 0.28);
      return true;
    }
    w.burst(this.x - dir * 2, this.y - 14, 4, STEEL_SPARK, 75, 3, 0.35);
    if (this.state !== 'strike' && this.state !== 'windup' && this.poise <= 0) {
      this.set('hurt');
      this.b.vx = dir * 95;
      this.facing = -dir;
      this.poise = 0.85;
    }
    return true;
  }

  draw(r: Renderer, camX: number, camY: number, time: number): void {
    let key: string;
    switch (this.state) {
      case 'guard':
        key = 'rsword.guard.0';
        break;
      case 'windup':
        key = 'rsword.windup.0';
        break;
      case 'strike':
        key = 'rsword.strike.0';
        break;
      case 'recover':
        key = 'rsword.strike.1';
        break;
      case 'hurt':
        key = 'rsword.hurt.0';
        break;
      case 'dying':
        key = `rsword.death.${this.t < 0.2 ? 0 : this.t < 0.5 ? 1 : 2}`;
        break;
      default:
        key = Math.abs(this.b.vx) > 2 ? `rsword.walk.${Math.floor(this.stride / 6) % 4}` : `rsword.idle.${Math.floor(time * 2 + this.phase) % 2}`;
    }
    const alpha = this.state === 'dying' && this.t > 1.7 ? Math.max(0, 1 - (this.t - 1.7) / 0.7) : 1;
    this.sprite(r, key, camX, camY, alpha);
  }
}

// ── 2. Royal Sentinel (Heavy Shield-Bearing Knight) ───────────────────────
export class RoyalSentinel extends Foe {
  readonly kind = 'rsent' as const;
  private b: Body;
  private home: number;
  private cooldown = 0;
  private lost = 0;
  private stride = 0;
  private blockFlash = 0;

  constructor(x: number, y: number) {
    super(x, y, 5, 'patrol');
    this.b = { x: x - 7, y: y - 26, w: 14, h: 26, vx: 0, vy: 0, grounded: true };
    this.home = x;
    this.facing = -1;
  }

  /** True when the Sentinel's heavy tower shield is raised in front. */
  get shielding(): boolean {
    return !this.dead && (this.state === 'patrol' || this.state === 'march' || this.state === 'block');
  }

  hurtbox(): Box | null {
    if (this.dead) return null;
    return { x: this.b.x - 1, y: this.b.y + 2, w: this.b.w + 2, h: this.b.h - 2 };
  }

  attackBox(): Box | null {
    if (this.state !== 'bash' || this.t > 0.18) return null;
    return { x: this.facing > 0 ? this.x + 2 : this.x - 20, y: this.y - 24, w: 18, h: 20 };
  }

  update(dt: number, w: World): void {
    this.t += dt;
    if (this.flash > 0) this.flash -= dt;
    if (this.blockFlash > 0) this.blockFlash -= dt;
    this.cooldown = Math.max(0, this.cooldown - dt);

    const p = w.player;
    const dx = p.x + p.w / 2 - this.x;
    const dy = p.y + p.h - this.y;
    const dist = Math.abs(dx);
    const sees = w.playerActive && dist < 136 && Math.abs(dy) < 52;
    const b = this.b;
    let speed = 0;

    switch (this.state) {
      case 'patrol':
        speed = 14;
        if (Math.abs(this.x - this.home) > 38 && Math.sign(this.x - this.home) === this.facing) this.facing = -this.facing;
        if (sees) {
          this.set('march');
          this.facing = dx > 0 ? 1 : -1;
        }
        break;
      case 'march':
        // Turns slowly so a player who dashes behind has a clean flank punish!
        if (this.t > 0.35 && Math.sign(dx) !== 0 && Math.sign(dx) !== this.facing) {
          this.facing = dx > 0 ? 1 : -1;
          this.t = 0;
        }
        this.lost = sees ? 0 : this.lost + dt;
        if (this.lost > 3) this.set('patrol');
        if (dist > 26) speed = 22;
        if (dist < 38 && Math.abs(dy) < 28 && this.cooldown <= 0 && w.playerActive) {
          this.facing = dx > 0 ? 1 : -1;
          this.set('windup');
          w.sfx('metal');
          w.burst(this.x + this.facing * 8, this.y - 16, 4, GOLD_SPARK, 45, 3, 0.3);
        }
        break;
      case 'block':
        if (this.t > 0.42) {
          // Immediately answers a blocked strike with a telegraphed shield bash!
          this.set('windup');
          w.sfx('metal');
        }
        break;
      case 'windup':
        if (this.t > 0.56) {
          this.set('bash');
          w.sfx('thud');
        }
        break;
      case 'bash':
        if (this.t < 0.15) b.vx = this.facing * 145;
        if (this.t > 0.25) {
          this.set('recover');
          w.burst(this.x + this.facing * 12, this.y - 3, 5, DUST, 40, 1, 0.45);
        }
        break;
      case 'recover':
        // Clear vulnerable recovery period with shield swung open!
        if (this.t > 0.95) {
          this.cooldown = 0.85;
          this.set('march');
        }
        break;
      case 'hurt':
        if (this.t > 0.3) this.set('march');
        break;
      case 'dying':
        if (this.t > 2.4) this.gone = true;
        break;
    }

    if (speed > 0) {
      const ahead = this.x + this.facing * 10;
      if (!w.groundAt(ahead, this.y + 2) || w.solidAt(ahead, this.y - 14)) {
        if (this.state === 'patrol') this.facing = -this.facing;
        speed = 0;
      }
      b.vx = this.facing * speed;
    } else if (this.state === 'bash' || this.state === 'hurt' || this.state === 'recover' || this.state === 'dying') {
      if (this.state !== 'bash' || this.t >= 0.15) b.vx *= Math.max(0, 1 - 10 * dt);
    } else {
      b.vx = 0;
    }

    walk(b, dt, w);
    this.x = b.x + b.w / 2;
    this.y = b.y + b.h;
    this.stride += Math.abs(b.vx) * dt;
  }

  hit(dmg: number, dir: number, w: World): boolean {
    if (!this.hurtbox()) return false;
    // Blocks frontal attacks (`dir` is blade travel direction; frontal means `dir === -this.facing`)!
    // Attacks from behind (`dir === this.facing`) OR during recover/windup/hurt deal full damage!
    if (this.shielding && dir === -this.facing) {
      this.blockFlash = 0.18;
      this.set('block');
      this.b.vx = dir * 35;
      w.sfx('clang');
      w.shove(this.x, 95);
      w.burst(this.x + this.facing * 10, this.y - 16, 8, GOLD_SPARK, 95, 3, 0.32);
      return false;
    }
    this.hp -= dmg;
    this.flash = 0.12;
    if (this.hp <= 0) {
      this.dead = true;
      this.set('dying');
      this.b.vx = dir * 50;
      w.sfx('hit');
      w.burst(this.x, this.y - 15, 9, GOLD_SPARK, 90, 3, 0.6);
      w.burst(this.x, this.y - 17, 5, CRIMSON_MIST, 50, 3, 0.7);
      w.bark?.(this.x, this.y - 32, 'Stand firm… for the Light…');
      w.drop(this.x, this.y - 12, 5, 0.35);
      return true;
    }
    w.burst(this.x - dir * 3, this.y - 16, 5, STEEL_SPARK, 80, 3, 0.35);
    if (this.state === 'recover') {
      this.set('hurt');
      this.b.vx = dir * 70;
    }
    return true;
  }

  draw(r: Renderer, camX: number, camY: number, time: number): void {
    let key: string;
    switch (this.state) {
      case 'block':
        key = 'rsent.block.0';
        break;
      case 'windup':
        key = 'rsent.windup.0';
        break;
      case 'bash':
        key = 'rsent.bash.0';
        break;
      case 'recover':
        key = 'rsent.recover.0';
        break;
      case 'hurt':
        key = 'rsent.hurt.0';
        break;
      case 'dying':
        key = `rsent.death.${this.t < 0.2 ? 0 : this.t < 0.5 ? 1 : 2}`;
        break;
      default:
        key = Math.abs(this.b.vx) > 1.5 ? `rsent.walk.${Math.floor(this.stride / 6) % 4}` : `rsent.idle.${Math.floor(time * 1.8 + this.phase) % 2}`;
    }
    const alpha = this.state === 'dying' && this.t > 1.7 ? Math.max(0, 1 - (this.t - 1.7) / 0.7) : 1;
    this.sprite(r, key, camX, camY, alpha);
  }
}

// ── 3. Dawn Archer (Ranged Royal Scout) ───────────────────────────────────
export class DawnArcher extends Foe {
  readonly kind = 'rarch' as const;
  private b: Body;
  private cooldown = 0.6;
  private stepCd = 0;
  private stride = 0;

  constructor(x: number, y: number) {
    super(x, y, 3, 'watch');
    this.b = { x: x - 5, y: y - 24, w: 10, h: 24, vx: 0, vy: 0, grounded: true };
    this.facing = -1;
  }

  hurtbox(): Box | null {
    if (this.dead) return null;
    return { x: this.b.x - 1, y: this.b.y + 2, w: this.b.w + 2, h: this.b.h - 2 };
  }

  update(dt: number, w: World): void {
    this.t += dt;
    if (this.flash > 0) this.flash -= dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.stepCd = Math.max(0, this.stepCd - dt);

    const p = w.player;
    const dx = p.x + p.w / 2 - this.x;
    const dy = p.y + p.h / 2 - (this.y - 14);
    const dist = Math.abs(dx);
    const sees = w.playerActive && dist < 195 && Math.abs(dy) < 92;
    const b = this.b;

    switch (this.state) {
      case 'watch':
        if (sees) {
          this.facing = dx > 0 ? 1 : -1;
          // Reposition away if player gets close, otherwise prepare visibly telegraphed shot
          if (dist < 56 && this.stepCd <= 0) {
            this.set('backstep');
            w.sfx('dash');
          } else if (this.cooldown <= 0 && dist < 185) {
            this.set('draw');
            w.sfx('bow');
          }
        }
        break;
      case 'backstep': {
        const away = dx > 0 ? -1 : 1;
        const ahead = this.x + away * 10;
        if (w.groundAt(ahead, this.y + 2) && !w.solidAt(ahead, this.y - 12)) {
          b.vx = away * 115;
        } else {
          b.vx = 0;
        }
        this.facing = dx > 0 ? 1 : -1;
        if (this.t > 0.28) {
          this.stepCd = 2.1;
          b.vx = 0;
          this.set('watch');
        }
        break;
      }
      case 'draw':
        this.facing = dx > 0 ? 1 : -1;
        b.vx = 0;
        // Clear 0.72s visible bow draw & golden arrow glint before release!
        if (this.t > 0.45 && this.t - dt <= 0.45) {
          w.burst(this.x + this.facing * 12, this.y - 15, 3, GOLD_SPARK, 30, 3, 0.22);
        }
        if (this.t > 0.72) {
          const len = Math.hypot(dx, dy * 0.65) || 1;
          const spd = 175;
          w.spawnProjectile?.({
            kind: 'arrow',
            x: this.x + this.facing * 10,
            y: this.y - 15,
            vx: (dx / len) * spd,
            vy: ((dy * 0.65) / len) * spd,
            damage: 1,
          });
          w.sfx('arrow');
          this.set('recover');
        }
        break;
      case 'recover':
        b.vx = 0;
        if (this.t > 0.75) {
          this.cooldown = 1.05;
          this.set('watch');
        }
        break;
      case 'hurt':
        b.vx *= Math.max(0, 1 - 9 * dt);
        if (this.t > 0.28) this.set('watch');
        break;
      case 'dying':
        b.vx *= Math.max(0, 1 - 9 * dt);
        if (this.t > 2.2) this.gone = true;
        break;
    }

    walk(b, dt, w);
    this.x = b.x + b.w / 2;
    this.y = b.y + b.h;
    this.stride += Math.abs(b.vx) * dt;
  }

  hit(dmg: number, dir: number, w: World): boolean {
    if (!this.hurtbox()) return false;
    this.hp -= dmg;
    this.flash = 0.11;
    if (this.hp <= 0) {
      this.dead = true;
      this.set('dying');
      this.b.vx = dir * 65;
      w.sfx('hit');
      w.burst(this.x, this.y - 14, 7, GOLD_SPARK, 85, 3, 0.5);
      w.burst(this.x, this.y - 16, 3, CRIMSON_MIST, 40, 3, 0.6);
      w.drop(this.x, this.y - 10, 4, 0.3);
      return true;
    }
    w.burst(this.x - dir * 2, this.y - 14, 4, STEEL_SPARK, 70, 3, 0.3);
    this.set('hurt');
    this.b.vx = dir * 105;
    this.facing = -dir;
    return true;
  }

  draw(r: Renderer, camX: number, camY: number, time: number): void {
    let key: string;
    switch (this.state) {
      case 'draw':
        key = this.t < 0.36 ? 'rarch.draw.0' : 'rarch.draw.1';
        break;
      case 'backstep':
        key = 'rarch.step.0';
        break;
      case 'recover':
        key = this.t < 0.18 ? 'rarch.fire.0' : 'rarch.idle.0';
        break;
      case 'hurt':
        key = 'rarch.hurt.0';
        break;
      case 'dying':
        key = `rarch.death.${this.t < 0.18 ? 0 : this.t < 0.45 ? 1 : 2}`;
        break;
      default:
        key = `rarch.idle.${Math.floor(time * 2 + this.phase) % 2}`;
    }
    const alpha = this.state === 'dying' && this.t > 1.5 ? Math.max(0, 1 - (this.t - 1.5) / 0.7) : 1;
    this.sprite(r, key, camX, camY, alpha);
  }
}

// ── 4. Gilded Champion (Elite Palace Guard) ───────────────────────────────
export class GildedChampion extends Foe {
  readonly kind = 'rchamp' as const;
  private b: Body;
  private home: number;
  private cooldown = 0;
  private guardCd = 0;
  private stride = 0;
  private poise = 0;

  constructor(x: number, y: number) {
    super(x, y, 9, 'patrol');
    this.b = { x: x - 7, y: y - 30, w: 14, h: 30, vx: 0, vy: 0, grounded: true };
    this.home = x;
    this.facing = -1;
  }

  hurtbox(): Box | null {
    if (this.dead) return null;
    return { x: this.b.x - 1, y: this.b.y + 3, w: this.b.w + 2, h: this.b.h - 3 };
  }

  attackBox(): Box | null {
    if (this.state === 'slash1' && this.t < 0.15)
      return { x: this.facing > 0 ? this.x + 2 : this.x - 24, y: this.y - 28, w: 22, h: 22 };
    if (this.state === 'slash2' && this.t < 0.16)
      return { x: this.facing > 0 ? this.x + 2 : this.x - 26, y: this.y - 30, w: 24, h: 24 };
    return null;
  }

  update(dt: number, w: World): void {
    this.t += dt;
    if (this.flash > 0) this.flash -= dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.guardCd = Math.max(0, this.guardCd - dt);
    this.poise = Math.max(0, this.poise - dt);

    const p = w.player;
    const dx = p.x + p.w / 2 - this.x;
    const dy = p.y + p.h - this.y;
    const dist = Math.abs(dx);
    const sees = w.playerActive && dist < 155 && Math.abs(dy) < 58;
    const b = this.b;
    let speed = 0;

    switch (this.state) {
      case 'patrol':
        speed = 18;
        if (Math.abs(this.x - this.home) > 36 && Math.sign(this.x - this.home) === this.facing) this.facing = -this.facing;
        if (sees) {
          this.set('engage');
          this.facing = dx > 0 ? 1 : -1;
          w.bark?.(this.x, this.y - 38, 'None pass.');
        }
        break;
      case 'engage':
        this.facing = dx > 0 ? 1 : -1;
        if (!sees) {
          if (this.t > 3) this.set('patrol');
          break;
        }
        if (dist > 34) speed = 42;
        if (dist < 44 && Math.abs(dy) < 32 && this.cooldown <= 0) {
          this.set('windup');
          w.sfx('metal');
          w.burst(this.x + this.facing * 4, this.y - 30, 5, GOLD_SPARK, 55, 3, 0.3);
        }
        break;
      case 'guard':
        b.vx = 0;
        if (this.t > 0.52) {
          this.guardCd = 3.2;
          this.set('windup');
          w.sfx('metal');
        }
        break;
      case 'windup':
        if (this.t > 0.52) {
          this.set('slash1');
          w.sfx('swing');
          w.spawnSlash?.(this.x + this.facing * 10, this.y - 16, this.facing, false);
        }
        break;
      case 'slash1':
        if (this.t < 0.13) b.vx = this.facing * 155;
        if (this.t > 0.28) {
          // Smooth 2-hit royal combo! Turns toward player before second arc
          this.facing = dx > 0 ? 1 : -1;
          this.set('comboPause');
        }
        break;
      case 'comboPause':
        b.vx *= Math.max(0, 1 - 10 * dt);
        if (this.t > 0.24) {
          this.set('slash2');
          w.sfx('swing');
          w.spawnSlash?.(this.x + this.facing * 12, this.y - 18, this.facing, false);
        }
        break;
      case 'slash2':
        if (this.t < 0.14) b.vx = this.facing * 165;
        if (this.t > 0.25) this.set('recover');
        break;
      case 'recover':
        // Generous fair punish window after completing 2-hit combo
        if (this.t > 0.9) {
          this.cooldown = 0.85;
          this.set('engage');
        }
        break;
      case 'hurt':
        if (this.t > 0.28) this.set('engage');
        break;
      case 'dying':
        if (this.t > 2.6) this.gone = true;
        break;
    }

    if (speed > 0) {
      const ahead = this.x + this.facing * 10;
      if (!w.groundAt(ahead, this.y + 2) || w.solidAt(ahead, this.y - 14)) {
        if (this.state === 'patrol') this.facing = -this.facing;
        speed = 0;
      }
      b.vx = this.facing * speed;
    } else if (this.state !== 'slash1' && this.state !== 'slash2') {
      b.vx *= Math.max(0, 1 - 9 * dt);
    }

    walk(b, dt, w);
    this.x = b.x + b.w / 2;
    this.y = b.y + b.h;
    this.stride += Math.abs(b.vx) * dt;
  }

  hit(dmg: number, dir: number, w: World): boolean {
    if (!this.hurtbox()) return false;
    if (this.state === 'guard' && dir === -this.facing) {
      w.sfx('clang');
      w.burst(this.x + this.facing * 10, this.y - 18, 8, GOLD_SPARK, 100, 3, 0.35);
      return false;
    }
    this.hp -= dmg;
    this.flash = 0.11;
    if (this.hp <= 0) {
      this.dead = true;
      this.set('dying');
      this.b.vx = dir * 50;
      w.sfx('hit');
      w.burst(this.x, this.y - 18, 12, GOLD_SPARK, 110, 3, 0.7);
      w.burst(this.x, this.y - 20, 8, CRIMSON_MIST, 65, 3, 0.85);
      w.bark?.(this.x, this.y - 38, 'For… the Radiant…');
      w.drop(this.x, this.y - 14, 10, 0.75);
      return true;
    }
    w.burst(this.x - dir * 2, this.y - 18, 5, GOLD_SPARK, 80, 3, 0.35);
    // Raises royal guard briefly after taking damage while idle/engaging
    if (this.state === 'engage' && this.guardCd <= 0) {
      this.set('guard');
      this.facing = -dir;
      return true;
    }
    if (this.state === 'recover' && this.poise <= 0) {
      this.set('hurt');
      this.b.vx = dir * 75;
      this.poise = 1.1;
    }
    return true;
  }

  draw(r: Renderer, camX: number, camY: number, time: number): void {
    let key: string;
    switch (this.state) {
      case 'guard':
        key = 'rchamp.guard.0';
        break;
      case 'windup':
      case 'comboPause':
        key = 'rchamp.windup.0';
        break;
      case 'slash1':
        key = 'rchamp.slash1.0';
        break;
      case 'slash2':
        key = 'rchamp.slash2.0';
        break;
      case 'recover':
        key = 'rchamp.recover.0';
        break;
      case 'hurt':
        key = 'rchamp.hurt.0';
        break;
      case 'dying':
        key = `rchamp.death.${this.t < 0.2 ? 0 : this.t < 0.55 ? 1 : 2}`;
        break;
      default:
        key = Math.abs(this.b.vx) > 2 ? `rchamp.walk.${Math.floor(this.stride / 7) % 4}` : `rchamp.idle.${Math.floor(time * 1.8 + this.phase) % 2}`;
    }
    const alpha = this.state === 'dying' && this.t > 1.9 ? Math.max(0, 1 - (this.t - 1.9) / 0.7) : 1;
    this.sprite(r, key, camX, camY, alpha);
  }
}
