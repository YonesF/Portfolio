/**
 * FINAL BOSS — KING ALDRIC, THE RADIANT SOVEREIGN
 *
 * A noble, composed elderly king wielding golden-ivory light magic (crimson-tainted
 * once his veil drops in Phase II). Completely distinct combat identity from Feilheim's Guardian:
 *   - Sovereign's Blade:  Deliberate golden sword slash with wide radiant crescent arc.
 *   - Royal Judgment:     Descending telegraphed pillars of golden light over the player's position.
 *   - Crown of Radiance:  Controlled fan of luminous golden orbs with generous spacing.
 *   - Sacred Dominion:    Marks floor rune zones that glow before erupting vertically.
 *   - Divine Protection:  Brief royal golden ward (absorbs 1 hit with resonant chime, then drops).
 *
 * 3-Phase Scripted Historical Defeat:
 *   Phase I   (hp > 16):  Calm, benevolent sovereign — fair, damageable, responsive combat.
 *   Phase II  (hp <= 16): Crimson eyes flare, golden magic reveals subtle crimson streaks, brief dialogue
 *                         ("Enough." / "You still believe this is a battle you can win.").
 *   Phase III (hp <= 5):  Skilled player reaching final threshold triggers Aldric's overwhelming final
 *                         judgment (awarding recognition) → deterministic Cinematic Defeat Sequence.
 *                         Natural player loss at any phase also triggers the Cinematic Defeat Sequence.
 *   Never softlocks, never ignores player skill, never triggers defeat twice!
 */
import type { Renderer } from '../engine/core.ts';
import { type Body } from '../engine/physics.ts';
import { Foe, walk } from '../combat/foes.ts';
import type { Box, World } from '../combat/types.ts';

const GOLD_FX = ['#fff5d4', '#f5dda0', '#d4af58'] as const;
const CRIMSON_FX = ['#ff5c6e', '#d43248', '#a51f32'] as const;

// Tuned by playtest bots (careful / mash / idle / avoid): a careful player sees his whole
// kit and reaches the final threshold in about a minute, a masher who never dodges
// usually falls first, and nobody can stand in his face trading blows.
export const ALDRIC_MAX_HP = 44;
export const ALDRIC_PHASE2_HP = 27;
export const ALDRIC_FINAL_HP = 9;
/**
 * Phase II patience: a player who only evades is not trapped in an endless duel.
 * After this many seconds he ends it himself (without the skilled recognition).
 */
export const ALDRIC_PATIENCE = 55;

export class KingAldric extends Foe {
  readonly kind = 'aldric' as const;
  private b: Body;
  phase: 1 | 2 | 3 = 1;
  private stride = 0;
  private lastAttacks: string[] = [];
  private wardHits = 0;
  private elapsedFight = 0;
  private phase2Triggered = false;
  private finalTriggered = false;
  private phase2Elapsed = 0;
  /** Brief radiance ring after his aegis turns a blade aside (drawn, seconds). */
  aegisFlash = 0;

  /** Fires once when entering Phase II ("Enough." dialogue + music shift). */
  onPhase2: (() => void) | null = null;
  /**
   * Fires once when the final judgment begins: `earned` when the player's blows forced
   * it (the skilled path), false when his Phase II patience ran out.
   */
  onFinalOverwhelm: ((earned: boolean) => void) | null = null;

  constructor(x: number, y: number) {
    super(x, y, ALDRIC_MAX_HP, 'waiting');
    this.b = { x: x - 10, y: y - 46, w: 20, h: 46, vx: 0, vy: 0, grounded: true };
    this.facing = -1;
    this.damage = 1;
  }

  get isBoss(): boolean {
    return true;
  }

  get awake(): boolean {
    return this.state !== 'waiting';
  }

  beginBattle(): void {
    if (this.state === 'waiting') this.set('idle');
  }

  /** Called by the Cinematic Defeat Sequence so Aldric walks calmly to stand over the fallen player. */
  enterStandOver(targetX: number): void {
    this.facing = targetX >= this.x ? 1 : -1;
    this.b.vx = 0;
    this.set('standOver');
  }

  /** Gentle walk during defeat sequence toward fallen player. */
  approachPlayer(targetX: number, dt: number, w: World): boolean {
    const stopDist = 34;
    const dx = targetX - this.x;
    this.facing = dx >= 0 ? 1 : -1;
    if (Math.abs(dx) <= stopDist) {
      this.b.vx = 0;
      this.set('standOver');
      return true;
    }
    this.b.vx = Math.sign(dx) * 38;
    walk(this.b, dt, w);
    this.x = this.b.x + this.b.w / 2;
    this.y = this.b.y + this.b.h;
    this.stride += Math.abs(this.b.vx) * dt;
    this.state = 'walk';
    return false;
  }

  hurtbox(): Box | null {
    if (this.dead || this.state === 'waiting' || this.state === 'phase2Shift' || this.state === 'finalCast' || this.state === 'standOver') {
      return null;
    }
    return { x: this.b.x, y: this.b.y + 4, w: this.b.w, h: this.b.h - 4 };
  }

  attackBox(): Box | null {
    if (this.state === 'slash' && this.t < 0.16) {
      const f = this.facing;
      return { x: f > 0 ? this.x + 2 : this.x - 36, y: this.y - 38, w: 34, h: 32 };
    }
    return null;
  }

  private choose(w: World): void {
    const p = w.player;
    const dx = p.x + p.w / 2 - this.x;
    const dist = Math.abs(dx);
    this.facing = dx >= 0 ? 1 : -1;

    const pool: string[] = [];
    if (dist < 76) pool.push('slashWind', 'slashWind', 'dominionWind');
    else pool.push('judgmentWind', 'crownWind', 'walk');
    if (dist >= 54) pool.push('dominionWind', 'crownWind');
    if (this.phase === 1 && this.hp < ALDRIC_MAX_HP - 4 && this.lastAttacks[0] !== 'ward') pool.push('ward');

    let next = pool[Math.floor(Math.random() * pool.length)];
    if (this.lastAttacks.length >= 2 && this.lastAttacks[0] === next && this.lastAttacks[1] === next) {
      next = next === 'slashWind' ? 'judgmentWind' : 'slashWind';
    }
    this.lastAttacks.unshift(next);
    this.lastAttacks.length = Math.min(2, this.lastAttacks.length);
    this.set(next);

    if (next === 'slashWind') w.sfx('metal');
    else if (next === 'judgmentWind' || next === 'crownWind' || next === 'dominionWind') w.sfx('chime');
    else if (next === 'ward') {
      this.wardHits = 1;
      w.sfx('chime');
    }
  }

  /** Triggers Phase II reveal deterministically once. */
  triggerPhase2(w: World): void {
    if (this.phase2Triggered) return;
    this.phase2Triggered = true;
    this.phase = 2;
    this.wardHits = 0;
    this.set('phase2Shift');
    w.shake(0.38);
    w.sfx('aldricPhase');
    w.burst(this.x, this.y - 32, 14, GOLD_FX, 110, 3, 0.7);
    w.burst(this.x, this.y - 36, 10, CRIMSON_FX, 90, 3, 0.8);
    this.onPhase2?.();
  }

  /**
   * Begins the final judgment exactly once: forced by the player's blows (`earned`),
   * or by his own decision when Phase II has gone on long enough.
   */
  triggerFinalDefeat(w: World, earned = true): void {
    if (this.finalTriggered) return;
    this.finalTriggered = true;
    this.phase = 3;
    this.wardHits = 0;
    this.set('finalCast');
    w.shake(0.5);
    w.sfx('aldricPhase');
    w.burst(this.x, this.y - 34, 18, GOLD_FX, 130, 3, 0.9);
    w.burst(this.x, this.y - 34, 14, CRIMSON_FX, 115, 3, 1.0);
    // He acknowledges the resistance before revealing what it was up against.
    w.bark?.(this.x, this.y - 56, earned ? 'You fight well. Now see what you were fighting.' : 'Enough. Kneel.');
    this.onFinalOverwhelm?.(earned);
  }

  update(dt: number, w: World): void {
    this.t += dt;
    if (this.flash > 0) this.flash -= dt;
    if (this.aegisFlash > 0) this.aegisFlash -= dt;
    if (this.state === 'waiting' || this.state === 'standOver') return;

    const p = w.player;
    const px = p.x + p.w / 2;
    const dx = px - this.x;
    const b = this.b;
    const tempo = this.phase >= 2 ? 0.82 : 1;
    const crimson = this.phase >= 2;
    let vx = 0;

    if (w.playerActive && this.state !== 'phase2Shift' && this.state !== 'finalCast') {
      this.elapsedFight += dt;
      // Defensive-play safety net: if player stalls cleanly for 42s in Phase I, reveal Phase II so fight always progresses
      if (!this.phase2Triggered && this.elapsedFight > 42) {
        this.triggerPhase2(w);
        return;
      }
      // …and in Phase II his patience runs out, so the duel always reaches its end.
      if (this.phase === 2) {
        this.phase2Elapsed += dt;
        if (this.phase2Elapsed > ALDRIC_PATIENCE) {
          this.triggerFinalDefeat(w, false);
          return;
        }
      }
    }

    switch (this.state) {
      case 'idle':
        this.facing = dx >= 0 ? 1 : -1;
        if (this.t > 0.62 * tempo && w.playerActive) this.choose(w);
        break;
      case 'walk':
        this.facing = dx >= 0 ? 1 : -1;
        vx = this.facing * (crimson ? 48 : 38);
        if (Math.abs(dx) < 62 || this.t > 1.35) this.choose(w);
        break;
      case 'ward':
        // Divine Protection: brief golden shield communicating royal power
        this.facing = dx >= 0 ? 1 : -1;
        if (this.t > 1.15 || this.wardHits <= 0) this.set('idle');
        break;
      case 'slashWind':
        if (this.t > 0.56 * tempo) {
          this.set('slash');
          w.sfx('swing');
          w.spawnSlash?.(this.x + this.facing * 16, this.y - 22, this.facing, crimson);
        }
        break;
      case 'slash':
        vx = this.t < 0.13 ? this.facing * 165 : 0;
        if (this.t > 0.24) this.set('slashRecover');
        break;
      case 'slashRecover':
        if (this.t > 0.72 * tempo) this.set('idle');
        break;
      case 'judgmentWind':
        this.facing = dx >= 0 ? 1 : -1;
        if (this.t > 0.52 * tempo) {
          // Royal Judgment: descending golden (or crimson-veined) pillars targeting player & flank
          w.spawnBeam?.(px, this.y, 0.72 * tempo, crimson);
          if (crimson) {
            w.spawnBeam?.(px - 58, this.y, 0.88 * tempo, true);
            w.spawnBeam?.(px + 58, this.y, 0.88 * tempo, true);
          }
          w.sfx('lightCast');
          this.set('castRecover');
        }
        break;
      case 'crownWind':
        this.facing = dx >= 0 ? 1 : -1;
        if (this.t > 0.55 * tempo) {
          // Crown of Radiance: controlled fan of 3 (or 4 in Phase II) spaced golden orbs
          const count = crimson ? 4 : 3;
          const baseAng = Math.atan2(p.y + p.h / 2 - (this.y - 26), px - this.x);
          const spread = 0.26;
          const spd = crimson ? 132 : 118;
          for (let i = 0; i < count; i++) {
            const offset = (i - (count - 1) / 2) * spread;
            w.spawnProjectile?.({
              kind: 'orb',
              x: this.x + this.facing * 16,
              y: this.y - 26,
              vx: Math.cos(baseAng + offset) * spd,
              vy: Math.sin(baseAng + offset) * spd,
              crimson,
              damage: 1,
            });
          }
          w.sfx('lightCast');
          this.set('castRecover');
        }
        break;
      case 'dominionWind':
        this.facing = dx >= 0 ? 1 : -1;
        if (this.t > 0.56 * tempo) {
          // Sacred Dominion: glowing floor rune areas that erupt vertically
          const offsets = crimson ? [-68, 0, 68] : [-44, 44];
          for (const off of offsets) {
            w.spawnRune?.(px + off, this.y, 0.85 * tempo, crimson);
          }
          w.sfx('lightCast');
          this.set('castRecover');
        }
        break;
      case 'castRecover':
        if (this.t > 0.88 * tempo) this.set('idle');
        break;
      case 'phase2Shift':
        if (this.t > 1.15) this.set('idle');
        break;
      case 'finalCast':
        // Sustained dramatic gathering of overwhelming golden-crimson light (handled by Game defeat sequence)
        if (Math.random() < dt * 28) {
          w.burst(this.x + (Math.random() - 0.5) * 32, this.y - 28 + (Math.random() - 0.5) * 20, 1, Math.random() > 0.45 ? GOLD_FX : CRIMSON_FX, 55, 3, 0.5);
        }
        break;
    }

    b.vx = vx;
    const before = b.x;
    walk(b, dt, w);
    this.x = b.x + b.w / 2;
    this.y = b.y + b.h;
    this.stride += Math.abs(b.x - before);
  }

  hit(dmg: number, dir: number, w: World): boolean {
    if (!this.hurtbox()) return false;
    // Divine Protection absorbs 1 hit with resonant golden chime and drops cleanly!
    if (this.state === 'ward' && this.wardHits > 0) {
      this.wardHits--;
      w.sfx('clang');
      w.burst(this.x + this.facing * 12, this.y - 26, 10, GOLD_FX, 110, 3, 0.45);
      this.set('idle');
      return false;
    }

    // Radiant Aegis: standing composed, his light turns a blade aside. He is open while
    // winding up an attack and wide open while recovering from one, so the duel rewards
    // reading him rather than swinging nonstop.
    if (this.state === 'idle' || this.state === 'walk') {
      this.aegisFlash = 0.18;
      w.sfx('clang');
      w.shove(this.x, 80);
      w.burst(this.x - dir * 10, this.y - 26, 7, this.phase >= 2 ? CRIMSON_FX : GOLD_FX, 95, 3, 0.32);
      return false;
    }

    // Clamp at ALDRIC_FINAL_HP so his bar visibly drops, then triggers the deterministic historical climax!
    this.hp = Math.max(ALDRIC_FINAL_HP, this.hp - dmg);
    this.flash = 0.1;
    w.burst(this.x, this.y - 28, 6, this.phase >= 2 ? CRIMSON_FX : GOLD_FX, 85, 3, 0.4);

    if (!this.phase2Triggered && this.hp <= ALDRIC_PHASE2_HP) {
      this.triggerPhase2(w);
      return true;
    }
    if (!this.finalTriggered && this.hp <= ALDRIC_FINAL_HP) {
      this.triggerFinalDefeat(w);
      return true;
    }
    return true;
  }

  draw(r: Renderer, camX: number, camY: number, time: number): void {
    let key: string;
    switch (this.state) {
      case 'waiting':
      case 'idle':
        key = `aldric.idle.${Math.floor(time * 1.6) % 2}`;
        break;
      case 'walk':
        key = `aldric.walk.${Math.floor(this.stride / 12) % 2}`;
        break;
      case 'slashWind':
        key = 'aldric.slashWind.0';
        break;
      case 'slash':
        key = 'aldric.slash.0';
        break;
      case 'slashRecover':
        key = 'aldric.slash.1';
        break;
      case 'judgmentWind':
      case 'crownWind':
      case 'dominionWind':
        key = 'aldric.castWind.0';
        break;
      case 'castRecover':
        key = 'aldric.cast.0';
        break;
      case 'ward':
        key = 'aldric.ward.0';
        break;
      case 'phase2Shift':
        key = 'aldric.phase2.0';
        break;
      case 'finalCast':
        key = 'aldric.finalCast.0';
        break;
      case 'standOver':
        key = 'aldric.standOver.0';
        break;
      default:
        key = 'aldric.idle.0';
    }
    // Radiant Aegis: a brief flare of his light where it turned the blade aside.
    if (this.aegisFlash > 0) r.glow('glow.sun', this.x - camX, this.y - 24 - camY, Math.min(1, this.aegisFlash / 0.18) * 0.8);
    this.sprite(r, key, camX, camY);
    // Subtle unmistakable crimson eye glow (intensifies in Phase II, III & StandOver!)
    const eyeX = this.x + this.facing * 2 - camX;
    const eyeY = this.y - 42 - camY;
    const eyeAlpha = this.phase >= 2 || this.state === 'standOver' ? 0.55 + Math.sin(time * 5) * 0.15 : 0.24;
    r.glow('glow.crimson', eyeX, eyeY, eyeAlpha);
  }
}
