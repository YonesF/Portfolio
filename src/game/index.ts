/**
 * Adventure Mode entry point — loaded on demand by src/scripts/adventure.ts.
 * Nothing in here runs (or downloads) until a visitor enters the game.
 */
import gameCss from './game.css?inline';
import { Game, type GameOptions } from './game.ts';
import { loadImage } from './engine/core.ts';
import { ATLAS_URL } from '../generated/atlas.ts';
import { art } from '../generated/art.ts';

export async function startAdventure(stage: HTMLElement, opts: GameOptions): Promise<() => void> {
  // Game styles ship inside this chunk so the portfolio's HTML stays lean.
  if (!document.getElementById('game-css')) {
    const style = document.createElement('style');
    style.id = 'game-css';
    style.textContent = gameCss;
    document.head.append(style);
  }
  const [atlas, sky, far, lights, mid, fog] = await Promise.all(
    [ATLAS_URL, art.sky.url, art.far.url, art['far-lights'].url, art.mid.url, art.fog.url].map(loadImage),
  );
  const game = new Game(stage, { atlas, sky, far, lights, mid, fog }, opts);
  game.start();
  // Dev-only handle for debugging from the console; stripped from production builds.
  if (import.meta.env.DEV) (window as unknown as { __game?: Game }).__game = game;
  return () => game.destroy();
}
