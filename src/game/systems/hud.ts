/**
 * The minimal combat HUD: hearts, souls and relics under the area name, and a
 * boss bar that only exists during the fight. It is DOM (crisp at any size,
 * readable by assistive tech) drawn with the game's own atlas sprites, and it
 * only touches the DOM when a value actually changes.
 */
import { ATLAS_URL, FRAMES } from '../../generated/atlas.ts';

const ATLAS_W = 512;

function paint(el: HTMLElement, key: string, scale: number): void {
  const f = FRAMES[key];
  if (!f) return;
  el.style.width = `${f[2] * scale}px`;
  el.style.height = `${f[3] * scale}px`;
  el.style.backgroundPosition = `${-f[0] * scale}px ${-f[1] * scale}px`;
  el.style.backgroundSize = `${ATLAS_W * scale}px auto`;
}

function sprite(key: string, scale: number, cls = ''): HTMLElement {
  const el = document.createElement('i');
  el.className = `g-spr${cls ? ` ${cls}` : ''}`;
  el.setAttribute('aria-hidden', 'true');
  paint(el, key, scale);
  return el;
}

export interface HudState {
  visible: boolean;
  /** Hearts only matter where something can hurt you (the crypt). */
  hearts: boolean;
  hp: number;
  maxHp: number;
  /** Extra hearts granted by a blessing (shown pale gold, lost first). */
  ward: number;
  souls: number;
  relics: readonly string[];
}

export const RELIC_NAMES: Record<string, string> = {
  emberheart: 'Emberheart',
  'phantom-sigil': 'Phantom Sigil',
  bloodstone: 'Bloodstone',
  'wanderers-grace': 'Wanderer’s Grace',
};

export class Hud {
  private stats: HTMLElement;
  private hearts: HTMLElement;
  private souls: HTMLElement;
  private soulCount: HTMLElement;
  private relics: HTMLElement;
  private boss: HTMLElement;
  private bossName: HTMLElement;
  private bossFill: HTMLElement;
  private bossChip: HTMLElement;
  private key = '';

  constructor(root: HTMLElement) {
    root.style.setProperty('--g-atlas', `url("${ATLAS_URL}")`);
    this.stats = document.createElement('div');
    this.stats.className = 'g-stats';
    this.stats.hidden = true;
    this.hearts = document.createElement('span');
    this.hearts.className = 'g-hearts';
    this.souls = document.createElement('span');
    this.souls.className = 'g-souls';
    this.soulCount = document.createElement('b');
    this.souls.append(sprite('prop.soul.1', 2), this.soulCount);
    this.relics = document.createElement('span');
    this.relics.className = 'g-relics';
    this.stats.append(this.hearts, this.souls, this.relics);
    root.querySelector('.g-area')?.append(this.stats);

    this.boss = document.createElement('div');
    this.boss.className = 'g-boss';
    this.boss.hidden = true;
    this.boss.innerHTML = '<p class="g-boss-name"></p><div class="g-boss-bar"><i class="g-boss-chip"></i><i class="g-boss-fill"></i></div>';
    this.bossName = this.boss.querySelector('.g-boss-name')!;
    this.bossChip = this.boss.querySelector('.g-boss-chip')!;
    this.bossFill = this.boss.querySelector('.g-boss-fill')!;
    root.append(this.boss);
  }

  update(s: HudState): void {
    const key = `${s.visible}|${s.hearts}|${s.hp}|${s.maxHp}|${s.ward}|${s.souls}|${s.relics.join(',')}`;
    if (key === this.key) return;
    this.key = key;
    this.stats.hidden = !s.visible;
    if (!s.visible) return;
    this.hearts.hidden = !s.hearts;
    const total = s.maxHp + s.ward;
    while (this.hearts.children.length < total) this.hearts.append(sprite('prop.hud-heart.0', 3, 'g-heart'));
    while (this.hearts.children.length > total) this.hearts.lastElementChild?.remove();
    [...this.hearts.children].forEach((el, i) => {
      const h = el as HTMLElement;
      const ward = i >= s.maxHp;
      const full = ward ? i - s.maxHp < s.ward : i < s.hp;
      paint(h, ward ? 'prop.hud-heart.2' : full ? 'prop.hud-heart.0' : 'prop.hud-heart.1', 3);
      h.classList.toggle('is-ward', ward);
    });
    this.hearts.setAttribute('aria-label', `Health ${s.hp} of ${s.maxHp}${s.ward ? `, plus ${s.ward} warding heart` : ''}`);
    this.hearts.setAttribute('role', 'img');
    this.soulCount.textContent = String(s.souls);
    this.souls.setAttribute('aria-label', `${s.souls} souls`);
    this.souls.setAttribute('role', 'img');
    this.souls.hidden = s.souls <= 0;
    const have = this.relics.dataset.have ?? '';
    if (have !== s.relics.join(',')) {
      this.relics.dataset.have = s.relics.join(',');
      this.relics.replaceChildren(
        ...s.relics.map((id) => {
          const el = sprite(`relic.${id}`, 2, 'g-relic');
          el.title = RELIC_NAMES[id] ?? id;
          return el;
        }),
      );
      this.relics.setAttribute('aria-label', s.relics.length ? `Relics: ${s.relics.map((r) => RELIC_NAMES[r] ?? r).join(', ')}` : '');
    }
  }

  /** Shakes the hearts when the player is hurt. */
  flinch(): void {
    this.hearts.classList.remove('is-hurt');
    void this.hearts.offsetWidth;
    this.hearts.classList.add('is-hurt');
  }

  showBoss(name: string, frac: number, style: 'guardian' | 'aldric1' | 'aldric2' = 'guardian'): void {
    if (this.boss.hidden) {
      this.boss.hidden = false;
      this.bossName.textContent = name;
    } else if (this.bossName.textContent !== name) {
      this.bossName.textContent = name;
    }
    this.boss.classList.toggle('is-aldric', style === 'aldric1' || style === 'aldric2');
    this.boss.classList.toggle('is-crimson', style === 'aldric2');
    const pct = `${Math.max(0, Math.min(1, frac)) * 100}%`;
    if (this.bossFill.style.width !== pct) {
      this.bossFill.style.width = pct;
      this.bossChip.style.width = pct;
    }
  }

  hideBoss(): void {
    this.boss.hidden = true;
    this.boss.classList.remove('is-aldric', 'is-crimson');
  }
}
