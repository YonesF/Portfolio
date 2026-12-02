/** Interactive places on the journey: quest archive, quest dialog, arsenal, bonfire. */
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

// ── Quest Archive: plaques choose the quest shown on the wall ───────────────
export function initQuestArchive(): void {
  const root = document.querySelector<HTMLElement>('[data-archive]');
  if (!root) return;
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const select = (tab: HTMLButtonElement, focus: boolean) => {
    if (tab.getAttribute('aria-selected') === 'true') {
      if (focus) tab.focus();
      return;
    }
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(t.getAttribute('aria-controls') ?? '');
      if (panel) panel.hidden = !on;
    }
    if (focus) tab.focus();
    // Keep the chosen plaque in view on the swipeable strip (phones).
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    sfx('select');
  };
  root.addEventListener('click', (e) => {
    const tab = (e.target as HTMLElement).closest<HTMLButtonElement>('[role="tab"]');
    if (tab) select(tab, false);
  });
  // Arrow keys move along the plaques (either direction), Home/End jump.
  root.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const next = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    select(tabs[(next + tabs.length) % tabs.length], true);
  });

  // Per-project gallery switcher inside the Quest Archive gold frame.
  root.querySelectorAll<HTMLElement>('[data-vision-gallery]').forEach((stage) => {
    const painting = stage.querySelector<HTMLElement>('.vision-painting');
    const img = stage.querySelector<HTMLImageElement>('[data-vision-img]');
    const backdrop = stage.querySelector<HTMLElement>('[data-vision-backdrop]');
    const countEl = stage.querySelector<HTMLElement>('[data-vision-count]');
    const capEl = stage.querySelector<HTMLElement>('[data-vision-cap-text]');
    const thumbs = [...stage.querySelectorAll<HTMLButtonElement>('[data-vision-slide]')];
    if (!painting || !img || thumbs.length < 2) return;

    let current = 0;
    const show = (index: number, silent = false) => {
      const next = (index + thumbs.length) % thumbs.length;
      if (next === current && !silent) return;
      current = next;
      const btn = thumbs[current];
      const src = btn.dataset.src ?? '';
      const alt = btn.dataset.alt ?? '';
      const caption = btn.dataset.caption ?? '';
      const fit = btn.dataset.fit === 'contain';
      const pos = btn.dataset.pos ?? '50% 50%';

      img.src = src;
      img.alt = alt;
      img.style.objectPosition = fit ? '50% 50%' : pos;
      painting.classList.toggle('is-contain', fit);
      if (backdrop) backdrop.style.backgroundImage = fit ? `url("${src}")` : '';
      if (countEl) countEl.textContent = `${current + 1} / ${thumbs.length}`;
      if (capEl) capEl.textContent = caption;
      thumbs.forEach((b, k) => b.setAttribute('aria-pressed', String(k === current)));
      if (!silent) sfx('blip');
    };

    stage.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const thumb = target.closest<HTMLButtonElement>('[data-vision-slide]');
      if (thumb) {
        show(Number(thumb.dataset.visionSlide ?? 0));
        return;
      }
      if (target.closest('[data-vision-prev]')) {
        show(current - 1);
        return;
      }
      if (target.closest('[data-vision-next]')) {
        show(current + 1);
      }
    });
  });
}

// ── Chronicle study: interactive arcane lectern ────────────────────────────
export function initChronicle(): void {
  const study = document.querySelector<HTMLElement>('[data-study]');
  if (!study) return;

  const lectern = study.querySelector<HTMLButtonElement>('[data-lectern]');
  const note = study.querySelector<HTMLElement>('[data-lectern-note]');
  const LORE = [
    'Inspired by The Terminator, The Matrix & Iron Man',
    'Raised on PS2, PS3, PS4, Xbox 360 & PC',
    'Daily ritual: building something new every single day',
    '2× Expo winner · AI, 3D Web-GIS & Full-Stack',
  ];
  let loreIndex = -1;
  let lecternTimer = 0;
  lectern?.addEventListener('click', () => {
    loreIndex = (loreIndex + 1) % LORE.length;
    if (note) {
      note.textContent = LORE[loreIndex];
      note.classList.add('is-lit');
    }
    lectern.classList.add('is-lit');
    sfx('blip');
    window.clearTimeout(lecternTimer);
    lecternTimer = window.setTimeout(() => {
      lectern.classList.remove('is-lit');
      note?.classList.remove('is-lit');
    }, 900);
  });
}

// ── Arsenal disciplines: reading three of them earns the Scholar ────────────
export function initDisciplines(): void {
  const list = document.querySelector<HTMLElement>('[data-disciplines]');
  if (!list) return;
  const read = new Set<string>();
  list.querySelectorAll<HTMLDetailsElement>('details[data-disc]').forEach((d) =>
    d.addEventListener('toggle', () => {
      if (!d.open) return;
      sfx('blip');
      read.add(d.dataset.disc!);
      if (read.size >= 3) unlock('scholar');
    }),
  );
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

// ── Arsenal tools: one item card for whichever tool is picked ──────────────
export function initArsenal(): void {
  const tools = document.querySelector<HTMLElement>('[data-tools]');
  const panel = document.querySelector<HTMLElement>('[data-inspect]');
  const data = readJSON<Record<string, { name: string; kind: string; description: string; icon: number; projects: Linked[] }>>('arsenal-data');
  if (!tools || !panel || !data) return;
  const seen = new Set<string>();

  const select = (id: string) => {
    const d = data[id];
    if (!d) return;
    tools.querySelectorAll<HTMLButtonElement>('.tool').forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.item === id)));
    panel.querySelector('[data-ins="name"]')!.textContent = d.name;
    panel.querySelector('[data-ins="kind"]')!.textContent = d.kind;
    panel.querySelector('[data-ins="description"]')!.textContent = d.description;
    (panel.querySelector('[data-ins="icon"]') as HTMLElement).style.setProperty('--i', String(d.icon));
    fillLinks(panel.querySelector('[data-ins="projects"]')!, d.projects, 'Not tied to a listed quest yet.');
    seen.add(id);
    if (seen.size >= 5) unlock('quartermaster');
  };
  tools.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>('.tool');
    if (!t?.dataset.item) return;
    select(t.dataset.item);
    sfx('select');
    // Stacked layouts: bring the card up beside your thumb if it is off screen.
    if (!finePointer() && window.innerWidth < 1000) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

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
  // The letter folds out on request; when it does, the pen is in your hand.
  const letter = form?.closest<HTMLDetailsElement>('details');
  letter?.addEventListener('toggle', () => {
    if (letter.open) form?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  });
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
