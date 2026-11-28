/** Optional discoveries: the blood moon, the old words, the cartographer. */
import { unlock, toast } from './achievements.ts';
import { sfx } from './sound.ts';

export function initSecrets(): void {
  // Three quick clicks on the moon.
  const hero = document.querySelector<HTMLElement>('.hero');
  const moon = document.querySelector<HTMLElement>('[data-moon]');
  let clicks: number[] = [];
  moon?.addEventListener('click', () => {
    const now = performance.now();
    clicks = [...clicks.filter((t) => now - t < 1800), now];
    if (clicks.length >= 3) {
      clicks = [];
      hero?.classList.toggle('is-blood-moon');
      sfx('fire');
      unlock('eclipse');
    }
  });

  // ↑ ↑ ↓ ↓ ← → ← → B A
  const code = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let pos = 0;
  document.addEventListener('keydown', (e) => {
    if (document.getElementById('adventure')?.hidden === false) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    pos = key === code[pos] ? pos + 1 : key === code[0] ? 1 : 0;
    if (pos === code.length) {
      pos = 0;
      unlock('old-words');
      toast('The old words', 'The kingdom remembers its first travellers.');
      hero?.classList.add('is-blood-moon');
    }
  });

  // Visit every section of the portfolio.
  const sections = [...document.querySelectorAll<HTMLElement>('[data-section]')];
  const seen = new Set<string>();
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        seen.add((e.target as HTMLElement).dataset.section!);
        io.unobserve(e.target);
      }
      if (seen.size === sections.length) unlock('cartographer');
    },
    { threshold: 0.25 },
  );
  sections.forEach((s) => io.observe(s));
}
