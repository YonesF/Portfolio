import type { Achievement } from './types.ts';

/** Optional achievements, shared by Portfolio Mode and Adventure Mode. */
export const achievements = [
  { id: 'awakened', title: 'The Awakening', hint: 'Enter Adventure Mode.', description: 'You stepped into the kingdom.' },
  { id: 'cartographer', title: 'Cartographer', hint: 'Visit every part of the portfolio.', description: 'Every region of the map, explored.' },
  { id: 'scholar', title: 'Scholar', hint: 'Study the disciplines in the arsenal.', description: 'You studied three disciplines of the craft.' },
  { id: 'quartermaster', title: 'Quartermaster', hint: 'Inspect the tools in the arsenal.', description: 'You examined five tools in the arsenal.' },
  { id: 'questgiver', title: 'Quest Giver', hint: 'Open a case study.', description: 'You read a full quest report.' },
  { id: 'kindled', title: 'Kindled', hint: 'Rest at the bonfire.', description: 'The flame remembers you.' },
  { id: 'treasure', title: 'Treasure Hunter', hint: 'Open a treasure chest.', description: 'Fortune favours the curious.' },
  { id: 'eclipse', title: 'Blood Moon', hint: 'Something about the moon…', description: 'You turned the moon red.', secret: true },
  { id: 'illusory', title: 'Not What It Seems', hint: 'Some walls are not what they seem.', description: 'You walked through an illusory wall.', secret: true },
  { id: 'old-words', title: 'Old Words', hint: 'An ancient sequence of keys.', description: '↑ ↑ ↓ ↓ ← → ← → B A', secret: true },
  { id: 'guardian', title: "The Guardian's Rest", hint: 'Something old waits beneath the mausoleum.', description: 'You laid the Forgotten Guardian to rest.', secret: true },
  { id: 'ossuary', title: 'Hollow Walls', hint: 'Not every crack is only a crack.', description: 'You broke into the hidden ossuary.', secret: true },
  { id: 'relics', title: 'Reliquary', hint: 'Gather the four relics of the crypt.', description: 'Emberheart, Phantom Sigil, Bloodstone and Wanderer’s Grace — all reclaimed.', secret: true },
  { id: 'forgotten-memory', title: 'The Kingdom Before the Fall', hint: 'Step through the golden memory in the crypt.', description: 'You relived the fall of Aurelheim and awakened in Feilheim.', secret: true },
  { id: 'radiant-defiance', title: 'Defier of the Crown', hint: 'Push the Radiant Sovereign to reveal his full power.', description: 'You stood your ground against King Aldric until his light broke the memory.', secret: true },
] as const satisfies readonly Achievement[];

export type AchievementId = (typeof achievements)[number]['id'];
