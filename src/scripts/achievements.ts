/** Achievements shared by both modes: persistence, toasts and the list dialog. */
import { achievements, type AchievementId } from '../content/achievements.ts';
import { store } from './storage.ts';
import { sfx } from './sound.ts';

const unlocked = new Set<string>(store.json<string[]>('ach', []));
const changed = new Set<() => void>();

export function isUnlocked(id: AchievementId): boolean {
  return unlocked.has(id);
}

export function unlockedCount(): number {
  return unlocked.size;
}

export function onAchievementsChange(fn: () => void): () => void {
  changed.add(fn);
  return () => changed.delete(fn);
}

export function unlock(id: AchievementId): void {
  if (unlocked.has(id)) return;
  const def = achievements.find((a) => a.id === id);
  if (!def) return;
  unlocked.add(id);
  store.set('ach', JSON.stringify([...unlocked]));
  sfx('achievement');
  toast('Achievement unlocked', def.title);
  changed.forEach((fn) => fn());
}

export function toast(label: string, text: string): void {
  const host = document.querySelector<HTMLElement>('[data-toasts]');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'toast frame frame--gold';
  el.innerHTML = `<svg class="px-icon" viewBox="0 0 16 16" aria-hidden="true"><use href="#px-trophy"></use></svg><b></b><span></span>`;
  el.querySelector('b')!.textContent = label;
  el.querySelector('span')!.textContent = text;
  host.append(el);
  // Never stack more than three; the oldest makes room.
  while (host.children.length > 3) host.firstElementChild?.remove();
  window.setTimeout(() => {
    el.classList.add('is-leaving');
    el.addEventListener('animationend', () => el.remove(), { once: true });
    window.setTimeout(() => el.remove(), 600);
  }, 4200);
}

export function initAchievementsUI(): void {
  const dialog = document.querySelector<HTMLDialogElement>('#ach-dialog');
  const paint = () => {
    document.querySelectorAll('[data-ach-count]').forEach((n) => {
      n.textContent = `${unlocked.size} / ${achievements.length}`;
    });
    dialog?.querySelectorAll<HTMLElement>('[data-ach]').forEach((li) => {
      const on = unlocked.has(li.dataset.ach!);
      li.classList.toggle('is-unlocked', on);
      if (on) {
        li.querySelector('h3')!.textContent = li.dataset.title ?? '';
        li.querySelector('p')!.textContent = li.dataset.desc ?? '';
      }
    });
  };
  paint();
  onAchievementsChange(paint);
  document.querySelectorAll('[data-achievements-open]').forEach((b) =>
    b.addEventListener('click', () => {
      sfx('open');
      dialog?.showModal();
    }),
  );
  if (dialog) wireDialog(dialog);
}

/** Close button, backdrop click and sound for a native <dialog>. */
export function wireDialog(dialog: HTMLDialogElement): void {
  dialog.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => sfx('close'));
}
