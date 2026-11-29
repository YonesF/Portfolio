/** Interactive portfolio sections: skill tree, quest dialog, arsenal, bonfire. */
import { unlock, wireDialog } from './achievements.ts';
import { sfx } from './sound.ts';
import { profile } from '../content/profile.ts';

interface Linked {
  id: string;
  title: string;
}

function readJSON<T>(id: string): T | null {
  const el = document.getElementById(id);
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as T;
  } catch {
    return null;
  }
}

function fillLinks(list: HTMLElement, items: Linked[], empty: string): void {
  list.replaceChildren(
    ...(items.length
      ? items.map((p) => {
          const li = document.createElement('li');
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'link-btn';
          b.dataset.case = p.id;
          b.textContent = p.title;
          li.append(b);
          return li;
        })
      : [Object.assign(document.createElement('li'), { className: 'none', textContent: empty })]),
  );
}

const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

// ── Skill tree ─────────────────────────────────────────────────────────────
export function initSkillTree(): void {
  const tree = document.querySelector<HTMLElement>('[data-skill-tree]');
  const panel = document.querySelector<HTMLElement>('[data-inscription]');
  const data = readJSON<Record<string, { name: string; note: string; branch: string; projects: Linked[] }>>('skill-data');
  if (!tree || !panel || !data) return;
  const seen = new Set<string>();
  let current = '';
  let hoverTimer = 0;

  const select = (id: string, announce: boolean) => {
    const d = data[id];
    if (!d || id === current) return;
    current = id;
    tree.querySelectorAll<HTMLButtonElement>('.node').forEach((n) => n.setAttribute('aria-pressed', String(n.dataset.skill === id)));
    panel.querySelector('[data-ins="branch"]')!.textContent = d.branch;
    panel.querySelector('[data-ins="name"]')!.textContent = d.name;
    panel.querySelector('[data-ins="note"]')!.textContent = d.note;
    fillLinks(panel.querySelector('[data-ins="projects"]')!, d.projects, 'Practised across my coursework and teams.');
    // A quick rune-glow on the inscription text only; the frame stays put.
    for (const el of panel.querySelectorAll<HTMLElement>('[data-ins="name"], [data-ins="note"]'))
      el.animate?.([{ opacity: 0.25, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'steps(3)' });
    if (announce) sfx('blip');
    seen.add(id);
    if (seen.size >= 5) unlock('scholar');
  };

  tree.addEventListener('click', (e) => {
    const node = (e.target as HTMLElement).closest<HTMLButtonElement>('.node');
    if (node?.dataset.skill) select(node.dataset.skill, true);
  });
  tree.addEventListener('focusin', (e) => {
    const node = (e.target as HTMLElement).closest<HTMLButtonElement>('.node');
    if (node?.dataset.skill) select(node.dataset.skill, false);
  });
  tree.addEventListener('pointerover', (e) => {
    if (!finePointer()) return;
    const node = (e.target as HTMLElement).closest<HTMLButtonElement>('.node');
    window.clearTimeout(hoverTimer);
    if (node?.dataset.skill) hoverTimer = window.setTimeout(() => select(node.dataset.skill!, true), 140);
  });
  tree.addEventListener('pointerleave', () => window.clearTimeout(hoverTimer));
  current = tree.querySelector<HTMLButtonElement>('.node[aria-pressed="true"]')?.dataset.skill ?? '';
}

// ── Quest log (case-study dialog) ─────────────────────────────────────────
export function initQuests(): void {
  const dialog = document.querySelector<HTMLDialogElement>('#case-dialog');
  if (!dialog) return;
  wireDialog(dialog);
  const frame = dialog.querySelector<HTMLElement>('.modal-frame');

  const open = (id: string) => {
    const panel = dialog.querySelector<HTMLElement>(`[data-case-panel="${CSS.escape(id)}"]`);
    if (!panel) return;
    const wasOpen = dialog.open;
    stopVideos();
    dialog.querySelectorAll<HTMLElement>('[data-case-panel]').forEach((p) => (p.hidden = p !== panel));
    if (!wasOpen) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>('.modal-close')?.focus({ preventScroll: true });
    }
    frame?.scrollTo({ top: 0 });
    if (wasOpen) {
      const title = panel.querySelector<HTMLElement>('.case-title');
      title?.setAttribute('tabindex', '-1');
      title?.focus({ preventScroll: true });
    }
    sfx('open');
    unlock('questgiver');
  };

  const stopVideos = () => {
    dialog.querySelectorAll('video').forEach((v) => {
      v.pause();
      const media = v.parentElement;
      const btn = media?.querySelector<HTMLButtonElement>('.case-play');
      if (btn) btn.hidden = false;
      v.remove();
      media?.querySelector('img')?.removeAttribute('hidden');
    });
  };
  dialog.addEventListener('close', stopVideos);

  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const trigger = t.closest<HTMLElement>('[data-case]');
    if (trigger?.dataset.case) {
      e.preventDefault();
      open(trigger.dataset.case);
      return;
    }
    const play = t.closest<HTMLButtonElement>('.case-play');
    if (play?.dataset.video) {
      const media = play.parentElement!;
      const video = document.createElement('video');
      video.src = play.dataset.video;
      video.poster = play.dataset.poster ?? '';
      video.controls = true;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.setAttribute('aria-label', 'Project demo video');
      media.querySelector('img')?.setAttribute('hidden', '');
      media.prepend(video);
      play.hidden = true;
      void video.play().catch(() => undefined);
      video.focus();
    }
  });
}

// ── Arsenal (inventory) ───────────────────────────────────────────────────
export function initArsenal(): void {
  const slots = document.querySelector<HTMLElement>('[data-slots]');
  const panel = document.querySelector<HTMLElement>('[data-inspect]');
  const data = readJSON<Record<string, { name: string; kind: string; description: string; icon: number; projects: Linked[] }>>('arsenal-data');
  if (!slots || !panel || !data) return;
  const seen = new Set<string>();

  const select = (id: string) => {
    const d = data[id];
    if (!d) return;
    slots.querySelectorAll<HTMLButtonElement>('.slot').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.item === id)));
    panel.querySelector('[data-ins="name"]')!.textContent = d.name;
    panel.querySelector('[data-ins="kind"]')!.textContent = d.kind;
    panel.querySelector('[data-ins="description"]')!.textContent = d.description;
    (panel.querySelector('[data-ins="icon"]') as HTMLElement).style.setProperty('--i', String(d.icon));
    fillLinks(panel.querySelector('[data-ins="projects"]')!, d.projects, 'Not tied to a listed quest yet.');
    seen.add(id);
    if (seen.size >= 5) unlock('quartermaster');
  };
  slots.addEventListener('click', (e) => {
    const s = (e.target as HTMLElement).closest<HTMLButtonElement>('.slot');
    if (s?.dataset.item) {
      select(s.dataset.item);
      sfx('select');
      if (!finePointer() && window.innerWidth < 1000) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });
  slots.addEventListener('focusin', (e) => {
    const s = (e.target as HTMLElement).closest<HTMLButtonElement>('.slot');
    if (s?.dataset.item) select(s.dataset.item);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((tab, _i, tabs) =>
    tab.addEventListener('click', () => {
      const kind = tab.dataset.filter!;
      tabs.forEach((t) => t.setAttribute('aria-pressed', String(t === tab)));
      slots.querySelectorAll<HTMLElement>('li[data-kind]').forEach((li) => (li.hidden = kind !== 'All' && li.dataset.kind !== kind));
      sfx('blip');
    }),
  );

  // The chest holds the CV.
  const chest = document.querySelector<HTMLButtonElement>('[data-chest]');
  const loot = document.querySelector<HTMLElement>('#chest-loot');
  const hint = document.querySelector<HTMLElement>('[data-chest-hint]');
  chest?.addEventListener('click', () => {
    if (chest.classList.contains('is-open')) return;
    chest.classList.add('is-open');
    chest.setAttribute('aria-expanded', 'true');
    chest.setAttribute('aria-label', 'Open treasure chest');
    sfx('chest');
    unlock('treasure');
    window.setTimeout(() => {
      if (loot) loot.hidden = false;
      if (hint) hint.textContent = 'The lid creaks open…';
      loot?.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });
    }, 380);
  });
}

// ── Bonfire ───────────────────────────────────────────────────────────────
export function initBonfire(): void {
  const fire = document.querySelector<HTMLButtonElement>('[data-bonfire]');
  const camp = fire?.closest<HTMLElement>('.campfire');
  const hint = document.querySelector<HTMLElement>('[data-bonfire-hint]');
  let timer = 0;
  fire?.addEventListener('click', () => {
    camp?.classList.add('is-kindled');
    sfx('fire');
    unlock('kindled');
    if (hint) hint.textContent = 'The flame remembers you.';
    window.clearTimeout(timer);
    timer = window.setTimeout(() => camp?.classList.remove('is-kindled'), 1400);
  });

  const form = document.querySelector<HTMLFormElement>('[data-raven]');
  const error = form?.querySelector<HTMLElement>('[data-raven-error]');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const name = String(data.get('name') ?? '').trim();
    const message = String(data.get('message') ?? '').trim();
    if (!name || !message) {
      if (error) error.hidden = false;
      (form.querySelector(name ? 'textarea' : 'input') as HTMLElement | null)?.focus();
      return;
    }
    if (error) error.hidden = true;
    const subject = encodeURIComponent(`Hello from ${name}`);
    const body = encodeURIComponent(`${message}\n\n— ${name}`);
    sfx('open');
    window.location.href = `mailto:${profile.email}?subject=${subject}&body=${body}`;
  });
}
