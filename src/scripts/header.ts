/** Header state, active-section highlighting, mobile menu, offscreen pausing. */

export function initHeader(): void {
  const header = document.querySelector<HTMLElement>('#site-header');
  const menuBtn = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
  const menu = document.querySelector<HTMLElement>('#mobile-nav');

  // Solid background once the page has scrolled.
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      header?.classList.toggle('is-solid', window.scrollY > 24);
      ticking = false;
    });
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // Highlight the section crossing the middle of the viewport.
  const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-nav]')];
  const sections = [...document.querySelectorAll<HTMLElement>('[data-section]')];
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const id = (e.target as HTMLElement).dataset.section;
        links.forEach((a) => a.setAttribute('aria-current', String(a.dataset.nav === id)));
      }
    },
    { rootMargin: '-45% 0px -50% 0px' },
  );
  sections.forEach((s) => io.observe(s));
  const hero = document.querySelector('#top');
  if (hero)
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting && e.intersectionRatio > 0.5) links.forEach((a) => a.setAttribute('aria-current', 'false'));
    }, { threshold: [0.5] }).observe(hero);

  // Mobile menu.
  const setMenu = (open: boolean) => {
    if (!menu || !menuBtn) return;
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close the map' : 'Open the map');
    header?.classList.toggle('is-solid', open || window.scrollY > 24);
  };
  menuBtn?.addEventListener('click', () => setMenu(menu?.hidden === true));
  menu?.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a')) setMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu && !menu.hidden) {
      setMenu(false);
      menuBtn?.focus();
    }
  });
  document.addEventListener('click', (e) => {
    if (!menu || menu.hidden) return;
    const t = e.target as Node;
    if (!menu.contains(t) && !menuBtn?.contains(t)) setMenu(false);
  });
}

/** Pauses CSS animations in sections that are off screen or in a hidden tab. */
export function initAmbient(): void {
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.target.classList.toggle('is-paused', !e.isIntersecting)),
    { rootMargin: '80px 0px' },
  );
  document.querySelectorAll('[data-ambient], [data-section]').forEach((el) => io.observe(el));
  document.addEventListener('visibilitychange', () => {
    document.documentElement.classList.toggle('is-hidden', document.hidden);
  });
}
