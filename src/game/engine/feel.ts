/**
 * Game feel: hitstop (a few frozen frames on impact), trauma-based screen
 * shake and brief slow motion. Shake is skipped entirely when the visitor
 * prefers reduced motion; hitstop and slow motion stay because they do not
 * move the picture.
 */
export class Feel {
  /** Seconds of frozen simulation left. */
  hitstop = 0;
  private trauma = 0;
  private slowT = 0;
  private slowScale = 1;
  private readonly reduced: boolean;

  constructor(reduced: boolean) {
    this.reduced = reduced;
  }

  stop(seconds: number): void {
    this.hitstop = Math.max(this.hitstop, seconds);
  }

  shake(amount: number): void {
    if (!this.reduced) this.trauma = Math.min(1, this.trauma + amount);
  }

  slowmo(seconds: number, scale: number): void {
    this.slowT = Math.max(this.slowT, seconds);
    this.slowScale = scale;
  }

  /** Multiplier for the simulation step (1 normally). */
  get timeScale(): number {
    return this.slowT > 0 ? this.slowScale : 1;
  }

  update(dt: number): void {
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    if (this.slowT > 0) this.slowT -= dt;
  }

  /** Whole-pixel camera offset for this frame. */
  offset(t: number): [number, number] {
    if (this.trauma <= 0) return [0, 0];
    const s = this.trauma * this.trauma * 4;
    return [Math.round(Math.sin(t * 71.3) * s), Math.round(Math.cos(t * 53.9) * s * 0.75)];
  }

  reset(): void {
    this.hitstop = 0;
    this.trauma = 0;
    this.slowT = 0;
  }
}
