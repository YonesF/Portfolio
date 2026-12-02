/**
 * Tavern music. Full volume while the hero is on screen, softer while you
 * scroll the rest of the page. It plays only while:
 *   sound is on · music is wanted · Adventure Mode is closed ·
 *   the tab is visible · the visitor has interacted
 * Browsers block audio before a user gesture, so nothing ever autoplays on load.
 */
import { audioGraph, soundEnabled, setSound, onSoundChange } from './sound.ts';
import { store } from './storage.ts';
import type { TavernBand } from './tavern.ts';

/** Share of the full level once the hero has scrolled away (≈ −10 dB). */
const SCROLLED_SHARE = 0.3;

let band: Promise<TavernBand> | null = null;
let playing = false;
let share = 1;
let heroVisible = false;
// Set again on init: a #adventure link opens Adventure Mode before music starts listening.
let adventureOpen = false;
let gestured = Boolean((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive);

const musicWanted = () => store.get('music') === 'on';
const shouldPlay = () => gestured && soundEnabled() && musicWanted() && !adventureOpen && !document.hidden;

function load(): Promise<TavernBand> | null {
  if (band) return band;
  const graph = audioGraph();
  if (!graph) return null;
  band = import('./tavern.ts').then((m) => new m.TavernBand(graph.ctx, graph.output));
  band.catch((err) => {
    console.error(err);
    band = null;
  });
  return band;
}

export function initMusic(): void {
  const hero = document.querySelector<HTMLElement>('.hero');
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-music-toggle]')];
  if (!hero) return;
  adventureOpen = document.documentElement.classList.contains('is-adventure');

  const paint = () => {
    const on = soundEnabled() && musicWanted();
    for (const b of buttons) {
      b.setAttribute('aria-pressed', String(on));
      b.title = on ? 'Mute the tavern music' : 'Play the tavern music';
      const label = b.querySelector('[data-music-label]');
      if (label) label.textContent = on ? 'Tavern music on' : 'Play tavern music';
    }
    hero.classList.toggle('is-music', playing);
  };

  const update = () => {
    const want = shouldPlay();
    const target = heroVisible ? 1 : SCROLLED_SHARE;
    if (want && (!playing || target !== share)) {
      playing = true;
      share = target;
      void load()?.then((b) => {
        if (playing) b.play(share);
      });
    } else if (!want && playing) {
      playing = false;
      void band?.then((b) => b.stop());
    }
    paint();
  };

  buttons.forEach((b) =>
    b.addEventListener('click', () => {
      gestured = true;
      if (!soundEnabled()) {
        store.set('music', 'on');
        setSound(true); // inside the click: allowed to start audio
      } else store.set('music', musicWanted() ? 'off' : 'on');
      update();
    }),
  );

  // Returning visitors who left sound on hear the tune after their first interaction.
  const onGesture = () => {
    gestured = true;
    window.removeEventListener('pointerdown', onGesture, true);
    window.removeEventListener('keydown', onGesture, true);
    void audioGraph()?.ctx.resume();
    update();
  };
  if (!gestured) {
    window.addEventListener('pointerdown', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
  }

  new IntersectionObserver(
    ([e]) => {
      heroVisible = e.isIntersecting && e.intersectionRatio >= 0.35;
      update();
    },
    { threshold: [0, 0.35, 0.7] },
  ).observe(hero);

  document.addEventListener('yf:adventure', (e) => {
    adventureOpen = Boolean((e as CustomEvent<boolean>).detail);
    update();
  });
  document.addEventListener('visibilitychange', update);
  onSoundChange(update);
  paint();

  // Dev-only handle for checking the state from the console; stripped from production builds.
  if (import.meta.env.DEV) (window as unknown as { __music?: object }).__music = { state: () => ({ playing, share, heroVisible }), band: () => band };
}
