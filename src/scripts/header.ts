/** Header state, active-section highlighting, RPG HUD animations, mobile menu, offscreen pausing. */
import { sfx } from './sound.ts';

export function initHeader(): void {
  const header = document.querySelector<HTMLElement>('#site-header');
  const menuBtn = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
  const menu = document.querySelector<HTMLElement>('#mobile-nav');
  const track = document.querySelector<HTMLElement>('[data-route-track]');
  const slider = document.querySelector<HTMLElement>('[data-route-slider]');
  const routeItems = [...document.querySelectorAll<HTMLLIElement>('[data-chapter-item]')];
  const routeLinks = [...document.querySelectorAll<HTMLAnchorElement>('.route [data-nav]')];
  const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-nav]')];
  const sections = [...document.querySelectorAll<HTMLElement>('[data-section]')];
  const hero = document.querySelector<HTMLElement>('#top');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const BURST_VECTORS: ReadonlyArray<[number, number]> = [
    [-30, -18],
    [-22, -28],
    [-8, -32],
    [10, -32],
    [24, -26],
    [32, -16],
    [-26, 12],
    [26, 12],
  ];

  const spawnBurst = (target: HTMLElement | undefined) => {
    if (!target || !track || reducedMotion.matches) return;
    const trackRect = track.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    if (!rect.width || !trackRect.width) return;
    const cx = rect.left - trackRect.left + rect.width / 2;
    const cy = rect.top - trackRect.top + rect.height / 2;

    BURST_VECTORS.forEach(([bx, by], i) => {
      const p = document.createElement('i');
      p.className = 'route-burst-px';
      p.setAttribute('aria-hidden', 'true');
      if (target.dataset.nav) p.dataset.chapter = target.dataset.nav;
      p.style.left = `${Math.round(cx)}px`;
      p.style.top = `${Math.round(cy)}px`;
      p.style.setProperty('--bx', `${bx}px`);
      p.style.setProperty('--by', `${by}px`);
      if (i % 3 === 1) p.dataset.tone = 'light';
      else if (i % 3 === 2) p.dataset.tone = 'mid';
      track.appendChild(p);
      const cleanup = () => p.remove();
      p.addEventListener('animationend', cleanup, { once: true });
      window.setTimeout(cleanup, 600);
    });
  };

  let flashTimer = 0;
  const triggerFlash = () => {
    if (!slider || reducedMotion.matches) return;
    slider.classList.remove('is-flash');
    void slider.offsetWidth;
    slider.classList.add('is-flash');
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => slider.classList.remove('is-flash'), 340);
  };

  const positionSlider = (id: string | null, animate: boolean) => {
    if (!slider || !track) return;
    const target = id ? routeLinks.find((a) => a.dataset.nav === id) : undefined;
    if (!target || target.offsetWidth === 0) {
      slider.classList.remove('is-on');
      return;
    }
    const trackRect = track.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const x = Math.round(rect.left - trackRect.left);
    const w = Math.round(rect.width);
    const wasOn = slider.classList.contains('is-on');

    if (!wasOn || !animate) {
      slider.style.transition = 'none';
      slider.style.setProperty('--sx', `${x}px`);
      slider.style.setProperty('--sw', `${w}px`);
      void slider.offsetWidth;
      slider.style.removeProperty('transition');
      slider.classList.add('is-on');
    } else {
      slider.style.setProperty('--sx', `${x}px`);
      slider.style.setProperty('--sw', `${w}px`);
    }
  };

  // Track which chapter is currently active so the RPG HUD bar & cursor lock onto it.
  let activeId: string | null = null;
  let initialized = false;
  const setActive = (id: string | null) => {
    if (id === activeId && initialized) return;
    const prev = activeId;
    activeId = id;
    const activeIndex = id ? routeItems.findIndex((li) => li.dataset.chapterItem === id) : -1;

    links.forEach((a) => a.setAttribute('aria-current', String(a.dataset.nav === id)));
    routeItems.forEach((li, i) => {
      if (activeIndex < 0) delete li.dataset.state;
      else if (i < activeIndex) li.dataset.state = 'passed';
      else if (i === activeIndex) li.dataset.state = 'active';
      else delete li.dataset.state;
    });

    if (header) {
      if (id) header.dataset.chapter = id;
      else delete header.dataset.chapter;
    }

    positionSlider(id, initialized && prev !== null);
    if (initialized && id && id !== prev) {
      triggerFlash();
      spawnBurst(routeLinks.find((a) => a.dataset.nav === id));
    }
    initialized = true;
  };

  // Lenis-style exponentially damped navbar visibility:
  // scrolling up glides the bar smoothly out; scrolling down (or reaching top) glides it back in.
  let hideCurrent = 0; // 0 = visible, 1 = hidden above viewport
  let hideTarget = 0;
  let hideRaf = 0;
  let hideLastTime = 0;
  let lastScrollY = Math.max(0, window.scrollY);
  let scrollAccum = 0;
  let navJumpUntil = 0;

  const applyHeaderHide = (t: number) => {
    if (!header) return;
    const clamped = Math.min(1, Math.max(0, t));
    const h = header.offsetHeight || 64;
    const y = -clamped * (h + 18);
    const opacity = 1 - Math.min(1, clamped * 1.18);
    if (clamped <= 0.001) {
      header.style.transform = '';
      header.style.opacity = '';
      header.classList.remove('is-nav-hidden');
    } else {
      header.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
      header.style.opacity = opacity.toFixed(3);
      header.classList.toggle('is-nav-hidden', clamped > 0.8);
    }
  };

  const stepHeaderHide = (now: number) => {
    const dt = hideLastTime ? Math.min(0.05, Math.max(0.001, (now - hideLastTime) / 1000)) : 0.016;
    hideLastTime = now;
    // Frame-rate independent Lenis damping: silky long-tail glide in (6.0), smooth glide out (7.4).
    const lambda = hideTarget > hideCurrent ? 7.4 : 6.0;
    const factor = 1 - Math.exp(-lambda * dt);
    hideCurrent += (hideTarget - hideCurrent) * factor;

    if (Math.abs(hideTarget - hideCurrent) < 0.0015) {
      hideCurrent = hideTarget;
      applyHeaderHide(hideCurrent);
      hideRaf = 0;
      hideLastTime = 0;
      return;
    }
    applyHeaderHide(hideCurrent);
    hideRaf = requestAnimationFrame(stepHeaderHide);
  };

  const setHeaderHidden = (hidden: boolean) => {
    const next = hidden ? 1 : 0;
    if (next === hideTarget) return;
    hideTarget = next;
    if (reducedMotion.matches) {
      hideCurrent = hideTarget;
      applyHeaderHide(hideCurrent);
      return;
    }
    if (!hideRaf) {
      hideLastTime = 0;
      hideRaf = requestAnimationFrame(stepHeaderHide);
    }
  };

  const syncHeaderVisibility = () => {
    const y = Math.max(0, window.scrollY);
    const dy = y - lastScrollY;
    lastScrollY = y;

    const menuOpen = Boolean(menu && !menu.hidden);
    const kbFocused = Boolean(header?.querySelector(':focus-visible'));
    if (y <= 48 || menuOpen || kbFocused || performance.now() < navJumpUntil) {
      scrollAccum = 0;
      setHeaderHidden(false);
      return;
    }

    if (dy === 0) return;
    if ((dy > 0 && scrollAccum < 0) || (dy < 0 && scrollAccum > 0)) {
      scrollAccum = 0;
    }
    scrollAccum += dy;

    // Scroll up -> smoothly disappear; scroll down -> smoothly appear.
    if (scrollAccum <= -10) {
      setHeaderHidden(true);
    } else if (scrollAccum >= 6) {
      setHeaderHidden(false);
    }
  };

  header?.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a')) {
      navJumpUntil = performance.now() + 850;
      setHeaderHidden(false);
    }
  });
  header?.addEventListener('focusin', () => {
    if (header.querySelector(':focus-visible')) setHeaderHidden(false);
  });

  // Tactile retro click feedback when choosing a chapter directly from the navbar.
  routeLinks.forEach((a) => {
    a.addEventListener('click', () => {
      sfx('select');
      spawnBurst(a);
    });
  });

  const syncActiveSection = () => {
    if (!sections.length) return;
    const vh = window.innerHeight || 800;
    const atBottom =
      window.scrollY > 40 && window.scrollY + vh >= document.documentElement.scrollHeight - 24;
    if (atBottom) {
      setActive(sections[sections.length - 1].dataset.section ?? null);
      return;
    }
    const focalY = vh * 0.4;
    if (hero && hero.getBoundingClientRect().bottom > focalY) {
      setActive(null);
      return;
    }
    let current: string | null = null;
    for (const s of sections) {
      if (s.getBoundingClientRect().top <= focalY) {
        current = s.dataset.section ?? null;
      }
    }
    setActive(current);
  };

  // Solid HUD state, Lenis-damped visibility, and active chapter highlight on scroll.
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      header?.classList.toggle('is-solid', window.scrollY > 24);
      syncHeaderVisibility();
      syncActiveSection();
      ticking = false;
    });
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener(
    'resize',
    () => {
      onScroll();
      positionSlider(activeId, false);
    },
    { passive: true },
  );
  // Re-measure slider once custom pixel fonts finish loading so width is pixel-exact.
  void document.fonts?.ready.then(() => positionSlider(activeId, false));

  // Mobile menu.
  const setMenu = (open: boolean) => {
    if (!menu || !menuBtn) return;
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close the map' : 'Open the map');
    header?.classList.toggle('is-solid', open || window.scrollY > 24);
    if (open) setHeaderHidden(false);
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
