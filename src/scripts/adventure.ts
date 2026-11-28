/**
 * Opens Adventure Mode. The game engine is a separate chunk that is only
 * downloaded the first time a visitor asks for it.
 */
import { unlock } from './achievements.ts';
import { sfx } from './sound.ts';

let stop: (() => void) | null = null;
let opener: HTMLElement | null = null;
let loading = false;

async function open(trigger?: HTMLElement): Promise<void> {
  if (stop || loading) return;
  const shell = document.getElementById('adventure');
  const stage = shell?.querySelector<HTMLElement>('[data-adv-stage]');
  const spinner = shell?.querySelector<HTMLElement>('[data-adv-loading]');
  if (!shell || !stage) return;
  loading = true;
  opener = trigger ?? (document.activeElement as HTMLElement | null);
  shell.hidden = false;
  if (spinner) spinner.hidden = false;
  document.dispatchEvent(new CustomEvent('yf:adventure', { detail: true }));
  document.documentElement.classList.add('is-locked');
  sfx('open');
  try {
    const { startAdventure } = await import('../game/index.ts');
    stop = await startAdventure(stage, { onExit: close });
    if (spinner) spinner.hidden = true;
    unlock('awakened');
    if (location.hash !== '#adventure') history.replaceState(null, '', '#adventure');
  } catch (err) {
    console.error(err);
    if (spinner) {
      spinner.hidden = false;
      spinner.innerHTML =
        '<p>The way is blocked — Adventure Mode could not load.</p><button type="button" class="btn btn--sm" data-adv-fail>Back to the portfolio</button>';
      spinner.querySelector('[data-adv-fail]')?.addEventListener('click', () => close());
    }
  } finally {
    loading = false;
  }
}

function close(): void {
  stop?.();
  stop = null;
  const shell = document.getElementById('adventure');
  if (shell) shell.hidden = true;
  shell?.querySelector('[data-adv-stage]')?.replaceChildren();
  document.dispatchEvent(new CustomEvent('yf:adventure', { detail: false }));
  document.documentElement.classList.remove('is-locked');
  if (location.hash === '#adventure') history.replaceState(null, '', location.pathname + location.search);
  sfx('close');
  opener?.focus({ preventScroll: true });
}

export function initAdventure(): void {
  document.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-adventure-launch]');
    if (t) void open(t);
  });
  if (location.hash === '#adventure') void open();
  // Warm the chunk when the visitor shows intent.
  const warm = () => void import('../game/index.ts').catch(() => undefined);
  document.querySelectorAll('[data-adventure-launch]').forEach((b) => {
    b.addEventListener('pointerenter', warm, { once: true });
    b.addEventListener('focus', warm, { once: true });
  });
}
