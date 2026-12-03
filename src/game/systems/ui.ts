/** DOM layer of Adventure Mode: HUD, dialogue box, panels, touch controls. */
import { soundEnabled, setSound, onSoundChange, sfx } from '../../scripts/sound.ts';
import type { Input } from '../engine/core.ts';

const icon = (name: string) => `<svg class="px-icon" viewBox="0 0 16 16" aria-hidden="true"><use href="#px-${name}"></use></svg>`;

export class GameUI {
  readonly root: HTMLElement;
  readonly viewport: HTMLElement;
  private areaName: HTMLElement;
  private title: HTMLElement;
  private hint: HTMLElement;
  private dialogue: HTMLElement;
  private speaker: HTMLElement;
  private line: HTMLElement;
  private panel: HTMLElement;
  private panelBody: HTMLElement;
  private minimap: HTMLElement;
  private mmPlayer: HTMLElement;
  readonly touch: HTMLElement;
  private actBtn: HTMLElement;
  private lastFocus: HTMLElement | null = null;
  private dialogueState: { lines: string[]; index: number; shown: number; timer: number; done: () => void } | null = null;
  private panelClose: (() => void) | null = null;
  private hintText = '';

  constructor(stage: HTMLElement, input: Input, signal: AbortSignal, handlers: { exit: () => void; map: () => void; help: () => void }) {
    const root = document.createElement('div');
    root.className = 'g-root';
    root.innerHTML = `
      <div class="g-viewport"></div>
      <div class="g-vignette" aria-hidden="true"></div>
      <header class="g-hud">
        <div class="g-area"><span class="g-area-kicker">Adventure Mode</span><span class="g-area-name"></span></div>
        <div class="g-minimap" aria-hidden="true"><div class="g-mm-track"><i class="g-mm-player"></i></div></div>
        <div class="g-buttons">
          <button type="button" class="btn btn--sm btn--icon" data-g="map" aria-label="Map and fast travel (M)" title="Map (M)">${icon('map')}</button>
          <button type="button" class="btn btn--sm btn--icon" data-g="sound" aria-pressed="false" aria-label="Sound: off" title="Sound">${icon('sound-off')}</button>
          <button type="button" class="btn btn--sm btn--icon" data-g="help" aria-label="Controls (H)" title="Controls (H)"><span aria-hidden="true" class="g-q">?</span></button>
          <button type="button" class="btn btn--sm btn--primary" data-g="exit">${icon('close')}<span class="g-exit-label">Return to portfolio</span></button>
        </div>
      </header>
      <div class="g-title" aria-live="polite"></div>
      <p class="g-hint" aria-live="polite"></p>
      <section class="g-dialogue frame" hidden aria-live="polite">
        <p class="g-speaker"></p>
        <p class="g-line"></p>
        <span class="g-next" aria-hidden="true">▼</span>
      </section>
      <div class="g-panel" hidden>
        <div class="g-panel-frame frame frame--gold" role="dialog" aria-modal="true" aria-labelledby="g-panel-h">
          <button type="button" class="btn btn--icon btn--sm g-panel-close" data-g="close" aria-label="Close panel (Esc)">${icon('close')}</button>
          <div class="g-panel-body"></div>
        </div>
      </div>
      <div class="g-touch" hidden>
        <div class="g-pad">
          <button type="button" class="g-tbtn" data-t="left" aria-label="Walk left">◀</button>
          <button type="button" class="g-tbtn" data-t="right" aria-label="Walk right">▶</button>
        </div>
        <div class="g-pad g-pad--actions">
          <button type="button" class="g-tbtn g-tbtn--act" data-t="interact" aria-label="Interact">Act</button>
          <button type="button" class="g-tbtn g-tbtn--dash" data-t="dash" aria-label="Dash">Dash</button>
          <button type="button" class="g-tbtn g-tbtn--strike" data-t="attack" aria-label="Strike">Strike</button>
          <button type="button" class="g-tbtn g-tbtn--jump" data-t="jump" aria-label="Jump">Jump</button>
        </div>
      </div>`;
    stage.append(root);
    this.root = root;
    const q = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
    this.viewport = q('.g-viewport');
    this.areaName = q('.g-area-name');
    this.title = q('.g-title');
    this.hint = q('.g-hint');
    this.dialogue = q('.g-dialogue');
    this.speaker = q('.g-speaker');
    this.line = q('.g-line');
    this.panel = q('.g-panel');
    this.panelBody = q('.g-panel-body');
    this.minimap = q('.g-minimap');
    this.mmPlayer = q('.g-mm-player');
    this.touch = q('.g-touch');
    this.actBtn = q('[data-t="interact"]');

    // HUD buttons
    root.addEventListener(
      'click',
      (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('[data-g]');
        if (!b) return;
        const what = b.dataset.g;
        if (what === 'exit') handlers.exit();
        else if (what === 'map') handlers.map();
        else if (what === 'help') handlers.help();
        else if (what === 'close') this.closePanel();
        else if (what === 'sound') {
          setSound(!soundEnabled());
          if (soundEnabled()) sfx('select');
        }
      },
      { signal },
    );
    const soundBtn = q<HTMLButtonElement>('[data-g="sound"]');
    const paintSound = (on: boolean) => {
      soundBtn.setAttribute('aria-pressed', String(on));
      soundBtn.setAttribute('aria-label', `Sound: ${on ? 'on' : 'off'}`);
      soundBtn.innerHTML = icon(on ? 'sound-on' : 'sound-off');
    };
    paintSound(soundEnabled());
    const off = onSoundChange(paintSound);
    signal.addEventListener('abort', off);

    // Clicking the panel backdrop closes it.
    this.panel.addEventListener('click', (e) => {
      if (e.target === this.panel) this.closePanel();
    }, { signal });
    // Tapping the dialogue advances it.
    this.dialogue.addEventListener('click', () => this.advance(), { signal });

    // Touch controls for coarse pointers.
    const coarse = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    if (coarse) {
      this.touch.hidden = false;
      root.classList.add('has-touch');
    }
    this.touch.querySelectorAll<HTMLElement>('[data-t]').forEach((b) => input.bindButton(b, b.dataset.t as 'left', signal));
  }

  get isTouch(): boolean {
    return !this.touch.hidden;
  }

  setArea(name: string): void {
    if (this.areaName.textContent !== name) this.areaName.textContent = name;
  }

  showTitle(title: string, subtitle: string, kicker?: string): void {
    this.title.innerHTML = '';
    this.title.classList.toggle('is-realm', Boolean(kicker));
    if (kicker) {
      const k = document.createElement('p');
      k.className = 'g-title-kicker';
      k.textContent = kicker;
      this.title.append(k);
    }
    const h = document.createElement('p');
    h.className = 'g-title-main';
    h.textContent = title;
    const s = document.createElement('p');
    s.className = 'g-title-sub';
    s.textContent = subtitle;
    this.title.append(h, s);
    this.title.classList.remove('is-on');
    void this.title.offsetWidth;
    this.title.classList.add('is-on');
  }

  setRealmTheme(realm: 'feilheim' | 'aurelheim'): void {
    this.root.classList.toggle('is-aurelheim', realm === 'aurelheim');
    const kicker = this.root.querySelector<HTMLElement>('.g-area-kicker');
    if (kicker) kicker.textContent = realm === 'aurelheim' ? 'Realm II · Aurelheim' : 'Adventure Mode';
  }

  setHint(text: string | null): void {
    const t = text ?? '';
    if (t === this.hintText) return;
    this.hintText = t;
    this.hint.textContent = t;
    this.hint.classList.toggle('is-on', Boolean(t));
    this.actBtn.classList.toggle('is-ready', Boolean(t));
  }

  setMinimap(visible: boolean, landmarks: Array<{ label: string; x: number }> = [], worldW = 1): void {
    this.minimap.style.visibility = visible ? 'visible' : 'hidden';
    if (!visible) return;
    const track = this.minimap.querySelector('.g-mm-track')!;
    track.querySelectorAll('.g-mm-mark').forEach((m) => m.remove());
    for (const l of landmarks) {
      const m = document.createElement('span');
      m.className = 'g-mm-mark';
      m.style.left = `${(l.x / worldW) * 100}%`;
      m.title = l.label;
      track.append(m);
    }
  }

  private mmLast = -1;
  setMinimapPlayer(t: number): void {
    const v = Math.round(t * 400) / 4;
    if (v === this.mmLast) return;
    this.mmLast = v;
    this.mmPlayer.style.left = `${v}%`;
  }

  // ── Dialogue (typewriter) ────────────────────────────────────────────
  get busy(): boolean {
    return Boolean(this.dialogueState) || !this.panel.hidden;
  }

  say(speaker: string, lines: string[], done: () => void): void {
    // A fading title card would sit right behind the box; let the words have the stage.
    this.title.classList.remove('is-on');
    this.dialogue.hidden = false;
    this.speaker.textContent = speaker;
    this.dialogueState = { lines, index: 0, shown: 0, timer: 0, done };
    this.line.textContent = '';
    this.setHint(null);
  }

  /** Called every frame by the game; reveals characters over time. */
  tick(dt: number, reduced: boolean): void {
    const d = this.dialogueState;
    if (!d) return;
    const text = d.lines[d.index];
    if (d.shown >= text.length) return;
    d.timer += dt;
    const cps = reduced ? 10_000 : 52;
    const before = d.shown;
    d.shown = Math.min(text.length, Math.floor(d.timer * cps));
    if (d.shown !== before) {
      this.line.textContent = text.slice(0, d.shown);
      if (Math.floor(d.shown / 3) !== Math.floor(before / 3) && text[d.shown - 1] !== ' ') sfx('talk');
    }
    this.dialogue.classList.toggle('is-complete', d.shown >= text.length);
  }

  advance(): void {
    const d = this.dialogueState;
    if (!d) return;
    const text = d.lines[d.index];
    if (d.shown < text.length) {
      d.shown = text.length;
      d.timer = text.length;
      this.line.textContent = text;
      this.dialogue.classList.add('is-complete');
      return;
    }
    if (d.index < d.lines.length - 1) {
      d.index++;
      d.shown = 0;
      d.timer = 0;
      this.line.textContent = '';
      this.dialogue.classList.remove('is-complete');
      sfx('blip');
      return;
    }
    this.endDialogue();
  }

  endDialogue(): void {
    const d = this.dialogueState;
    this.dialogueState = null;
    this.dialogue.hidden = true;
    this.dialogue.classList.remove('is-complete');
    d?.done();
  }

  // ── Panels ───────────────────────────────────────────────────────────
  openPanel(html: string, onClose: () => void, wire?: (body: HTMLElement) => void): void {
    this.lastFocus = document.activeElement as HTMLElement | null;
    this.panelBody.innerHTML = html;
    this.panel.hidden = false;
    this.panelClose = onClose;
    this.panelBody.scrollTop = 0;
    wire?.(this.panelBody);
    sfx('open');
    requestAnimationFrame(() => this.panel.querySelector<HTMLElement>('.g-panel-close')?.focus({ preventScroll: true }));
  }

  get panelOpen(): boolean {
    return !this.panel.hidden;
  }

  closePanel(): void {
    if (this.panel.hidden) return;
    this.panel.hidden = true;
    this.panelBody.innerHTML = '';
    const cb = this.panelClose;
    this.panelClose = null;
    sfx('close');
    cb?.();
    this.lastFocus?.focus?.({ preventScroll: true });
  }

  /** Keeps Tab inside the open panel. */
  trapFocus(e: KeyboardEvent): void {
    if (e.key !== 'Tab' || this.panel.hidden) return;
    const items = [...this.panel.querySelectorAll<HTMLElement>('button, a[href], summary, [tabindex]:not([tabindex="-1"])')].filter(
      (el) => el.offsetParent !== null,
    );
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
}
