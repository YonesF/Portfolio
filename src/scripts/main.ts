/** Portfolio Mode entry point. Small, deferred, and independent of the game. */
import { initDuelLoader } from './duel-loader.ts';
import { initHeader, initAmbient } from './header.ts';
import { initSoundToggles } from './sound.ts';
import { initAchievementsUI } from './achievements.ts';
import { initQuestArchive, initChronicle, initDisciplines, initQuests, initArsenal, initBonfire } from './sections.ts';
import { initSecrets } from './secrets.ts';
import { initAdventure } from './adventure.ts';
import { initMusic } from './music.ts';

const steps = [initDuelLoader, initHeader, initAmbient, initSoundToggles, initAchievementsUI, initQuestArchive, initChronicle, initDisciplines, initQuests, initArsenal, initBonfire, initSecrets, initAdventure, initMusic];
for (const step of steps) {
  try {
    step();
  } catch (err) {
    // One broken widget must never take the rest of the page down.
    console.error(err);
  }
}

// Lazy-load the living hero environment only on pages with native raster art and motion enabled.
if (document.querySelector('.hero--native') && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  void import('./hero-env.ts')
    .then((m) => m.initHeroEnvironment())
    .catch((err) => console.error(err));
}

document.documentElement.classList.add('js');
