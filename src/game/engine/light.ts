/**
 * Darkness for the crypt: a low-resolution overlay filled with shadow, with
 * lights cut out of it. Each light is a pre-rendered, ordered-dithered disc,
 * so falloff stays in crisp pixel bands instead of a smooth blur.
 */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export class Lighting {
  private canvas = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private discs = new Map<number, HTMLCanvasElement>();

  constructor() {
    this.g = this.canvas.getContext('2d')!;
  }

  /** A radius bucket (multiples of 4px) so similar lights share one sprite. */
  private disc(radius: number): HTMLCanvasElement {
    const r = Math.max(4, Math.round(radius / 4) * 4);
    let c = this.discs.get(r);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = r * 2;
    const g = c.getContext('2d')!;
    const img = g.createImageData(r * 2, r * 2);
    for (let y = 0; y < r * 2; y++)
      for (let x = 0; x < r * 2; x++) {
        const d = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
        if (d >= 1) continue;
        // Smooth falloff, then quantised to five bands with a 4x4 ordered dither.
        const v = 1 - Math.max(0, (d - 0.25) / 0.75);
        const k = v * v * (3 - 2 * v);
        const level = Math.min(4, Math.floor(k * 4 + (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16));
        img.data[(y * r * 2 + x) * 4 + 3] = level * 63;
      }
    g.putImageData(img, 0, 0);
    this.discs.set(r, c);
    return c;
  }

  /** Starts a frame: everything dark at `alpha`. */
  begin(w: number, h: number, alpha: number): void {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const g = this.g;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, w, h);
    g.fillStyle = `rgba(4, 5, 9, ${alpha})`;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-out';
  }

  /** Cuts a light out of the darkness. */
  light(x: number, y: number, radius: number, strength = 1): void {
    if (strength <= 0) return;
    const d = this.disc(radius);
    const r = d.width / 2;
    this.g.globalAlpha = Math.min(1, strength);
    this.g.drawImage(d, Math.round(x - r), Math.round(y - r));
  }

  /** Thins the darkness along a 1px line: the lit lip of something you can stand on. */
  edge(x: number, y: number, w: number, strength: number): void {
    const g = this.g;
    g.globalAlpha = strength;
    g.fillStyle = '#000';
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), 1);
  }

  /** A soft vertical shaft (moonlight through a broken ceiling). */
  shaft(x0: number, x1: number, strength: number): void {
    const g = this.g;
    g.globalAlpha = strength;
    g.fillStyle = '#000';
    g.fillRect(Math.round(x0), 0, Math.round(x1 - x0), this.canvas.height);
  }

  end(ctx: CanvasRenderingContext2D): void {
    this.g.globalAlpha = 1;
    this.g.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.canvas, 0, 0);
  }
}
