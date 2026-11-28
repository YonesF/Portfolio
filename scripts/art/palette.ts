/**
 * The controlled palette every sprite and layer is painted with.
 * The nine base colours come from the brief; the ramps in between are
 * derived from them so all art shares one light and one universe.
 */
import { hex } from '../lib/pixmap.ts';

export const P = {
  // Brief palette
  abyss: hex('#08090D'),
  obsidian: hex('#101116'),
  stone: hex('#1B1C24'),
  ash: hex('#82818C'),
  gold: hex('#C5A46D'),
  blood: hex('#873838'),
  mystic: hex('#665080'),
  ember: hex('#E88B42'),
  parchment: hex('#E7DFCE'),

  // Night sky ramp (slate with a breath of mystic purple)
  sky0: hex('#0a0b11'),
  sky1: hex('#0e1018'),
  sky2: hex('#131521'),
  sky3: hex('#191c2b'),
  sky4: hex('#212437'),
  sky5: hex('#2a2d44'),
  sky6: hex('#343651'),
  sky7: hex('#3f405e'),

  // Clouds lit by the moon
  cloud0: hex('#1d2032'),
  cloud1: hex('#2a2e46'),
  cloud2: hex('#3b3f5d'),
  cloud3: hex('#555876'),
  cloud4: hex('#777a96'),
  cloud5: hex('#a3a3b8'),

  // Moon
  moon0: hex('#f3ecdc'),
  moon1: hex('#E7DFCE'),
  moon2: hex('#cfc6b2'),
  moon3: hex('#b3aa97'),
  halo0: hex('#4a4a68'),
  halo1: hex('#5c5b78'),

  // Stone and architecture
  st0: hex('#0d0e14'),
  st1: hex('#14151d'),
  st2: hex('#1B1C24'),
  st3: hex('#24252f'),
  st4: hex('#2e2f3c'),
  st5: hex('#3c3d4c'),
  st6: hex('#50515f'),
  st7: hex('#6a6976'),
  st8: hex('#82818C'),
  st9: hex('#a8a6b1'),

  // Silhouette layers (cold, darker with distance from the viewer)
  far0: hex('#181a28'),
  far1: hex('#1e2131'),
  far2: hex('#262a3c'),
  far3: hex('#33374d'),
  far4: hex('#454962'),

  // Gold
  gold0: hex('#3f3321'),
  gold1: hex('#6b5634'),
  gold2: hex('#97794a'),
  gold3: hex('#C5A46D'),
  gold4: hex('#e3c891'),

  // Blood / foliage
  red0: hex('#2a1214'),
  red1: hex('#45191c'),
  red2: hex('#622427'),
  red3: hex('#873838'),
  red4: hex('#a6443c'),
  red5: hex('#c45a47'),

  // Ember / fire
  fire0: hex('#5e2a17'),
  fire1: hex('#9c4520'),
  fire2: hex('#cf6a2c'),
  fire3: hex('#E88B42'),
  fire4: hex('#f6b462'),
  fire5: hex('#fde3a0'),
  fire6: hex('#fff6dc'),

  // Mystic
  mys0: hex('#211a2e'),
  mys1: hex('#352a47'),
  mys2: hex('#4c3b63'),
  mys3: hex('#665080'),
  mys4: hex('#8a71a8'),
  mys5: hex('#b39cd0'),

  // Parchment
  par0: hex('#5f574a'),
  par1: hex('#8f8676'),
  par2: hex('#bdb39f'),
  par3: hex('#E7DFCE'),
  par4: hex('#f6f1e6'),

  // Wood and leather
  wood0: hex('#1f1612'),
  wood1: hex('#2f211a'),
  wood2: hex('#443024'),
  wood3: hex('#5d4331'),
  wood4: hex('#7a5a40'),

  // Moss (used sparingly)
  moss0: hex('#18201e'),
  moss1: hex('#22302b'),
  moss2: hex('#31443a'),

  // Cool steel
  steel0: hex('#1c1d27'),
  steel1: hex('#2b2c39'),
  steel2: hex('#41424f'),
  steel3: hex('#5d5e6c'),
  steel4: hex('#82818C'),
  steel5: hex('#b4b3bd'),
  steel6: hex('#dcdbe2'),
} as const;

export type PaletteKey = keyof typeof P;
