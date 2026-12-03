/**
 * The handcrafted kingdom. Terrain is described as height runs and then
 * rasterised into a tile grid. Tile legend:
 *   .  air            #  ground (top tile drawn automatically)
 *   B  stone block    =  one-way plank       F  interior floor
 *   I  illusory wall (drawn like stone, but you can walk through it)
 */
import { journeySorted } from '../../content/journey.ts';
import { skillTree } from '../../content/skills.ts';
import { FACADE_DOOR_X, FRAMES } from '../../generated/atlas.ts';
import type { AreaDef, AreaId, EntityDef } from './types.ts';
import { crypt } from './crypt.ts';

export const T = 16;
const ROWS = 15;

type Grid = string[][];

function grid(cols: number): Grid {
  return Array.from({ length: ROWS }, () => Array<string>(cols).fill('.'));
}
function fill(g: Grid, x0: number, x1: number, y0: number, y1: number, ch: string): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = ch;
}
/** Ground runs: [startCol, surfaceRow]; each run lasts until the next. */
function terrain(g: Grid, runs: Array<[number, number]>, cols: number): void {
  runs.forEach(([x0, row], i) => {
    const x1 = (runs[i + 1]?.[0] ?? cols) - 1;
    fill(g, x0, x1, row, ROWS - 1, '#');
  });
}
function surfaceRow(g: Grid, col: number): number {
  for (let y = 0; y < ROWS; y++) if ('#BF'.includes(g[y][col])) return y;
  return ROWS;
}
const px = (col: number) => col * T + T / 2;

/** A house front; `label` names what waits inside in the door's prompt. */
function facade(name: string, leftCol: number, groundY: number, to?: { area: AreaId; spawn: string }, label?: string): EntityDef[] {
  const w = FRAMES[`facade.${name}.0`]?.[2] ?? FRAMES[`facade.${name}`][2];
  const doorX = leftCol * T + (FACADE_DOOR_X[name] ?? w / 2);
  const list: EntityDef[] = [{ kind: 'facade', x: leftCol * T + w / 2, y: groundY, sprite: `facade.${name}`, back: true }];
  if (to) list.push({ kind: 'door', x: doorX, y: groundY, to, verb: 'Enter', name: label });
  return list;
}

// ── The kingdom (outdoor) ─────────────────────────────────────────────────
function kingdom(): AreaDef {
  const cols = 200;
  const g = grid(cols);
  terrain(
    g,
    [
      [0, 12], [32, 11], [36, 10], [40, 11], [44, 12],
      [120, 11], [128, 10], [136, 11], [144, 12], [152, 11], [160, 12], [172, 11],
    ],
    cols,
  );
  fill(g, 0, 0, 0, ROWS - 1, 'B');
  fill(g, cols - 1, cols - 1, 0, ROWS - 1, 'B');
  fill(g, 4, 5, 2, 11, 'I');
  fill(g, 36, 39, 8, 8, '=');
  const gy = (col: number) => surfaceRow(g, col) * T;
  const at = (col: number) => ({ x: px(col), y: gy(col) });

  const gap = Math.min(7, Math.floor((168 - 105) / Math.max(1, journeySorted.length - 1)));
  const milestoneCols = journeySorted.map((_, i) => 105 + i * gap);
  const mausoleumX = px(21);
  const entities: EntityDef[] = [
    // Awakening Grounds
    { kind: 'chest', ...at(2), id: 'secret', panel: { kind: 'loot', id: 'secret' }, verb: 'Open' },
    { kind: 'decor', ...at(3), sprite: 'prop.bones' },
    { kind: 'decor', ...at(7), sprite: 'prop.fern' },
    { kind: 'decor', ...at(8), sprite: 'prop.tomb' },
    { kind: 'crow', x: px(8), y: gy(8) - 13, sprite: 'prop.crow', name: 'Crow', lines: ['Caw. Some walls are not what they seem… caw!'], verb: 'Listen' },
    { kind: 'decor', ...at(13), sprite: 'prop.cross' },
    { kind: 'decor', ...at(14), sprite: 'prop.fern' },
    {
      kind: 'npc',
      ...at(16),
      sprite: 'npc.elder',
      name: 'Old Wanderer',
      flip: true,
      verb: 'Talk',
      lines: [
        'Ah — a traveller wakes. Welcome to Feilheim, the realm of Yones Feili: junior developer of maps, data and AI.',
        'Each house in town keeps a part of his story: the Hall of Memories, the Ancient Library, the Guild Hall and the Blacksmith.',
        'Walk with A and D or the arrow keys, jump with Space, and press E or ↑ to talk, read and open. M shows the map. Esc returns you to the portfolio.',
        'Strike with J or X and dash with L, C or Shift — the straw post by the mausoleum will not mind.',
        'Beneath that mausoleum lies the Hollow Crypt. The dead there are restless; go down only if you want a fight. Nothing of his story is hidden below.',
      ],
    },
    { kind: 'decor', ...at(18), sprite: 'prop.grave' },
    { kind: 'decor', x: mausoleumX, y: gy(21), sprite: 'prop.mausoleum', back: true },
    { kind: 'door', x: mausoleumX, y: gy(21), to: { area: 'crypt', spawn: 'entry' }, verb: 'Descend into the Hollow Crypt (optional)' },
    { kind: 'foe', foe: 'dummy', ...at(24) },
    { kind: 'decor', ...at(26), sprite: 'prop.deadtree', back: true },
    { kind: 'sign', ...at(27), sprite: 'prop.signpost', name: 'Signpost', verb: 'Read', lines: ['East → the town of Feilheim, the Forgotten Road and, at its end, the Bonfire.', 'Down → the Hollow Crypt, for those who seek a fight. Nothing there is required.'] },
    { kind: 'lamp', ...at(30) },
    { kind: 'decor', ...at(33), sprite: 'prop.swordstone' },
    { kind: 'decor', ...at(34), sprite: 'prop.rock' },
    { kind: 'chest', x: px(37) + 8, y: 8 * T, id: 'hill', panel: { kind: 'loot', id: 'cv' }, verb: 'Open' },
    { kind: 'decor', ...at(39), sprite: 'prop.mushroom' },
    { kind: 'decor', ...at(42), sprite: 'prop.bush' },
    { kind: 'decor', ...at(44), sprite: 'prop.fern' },
    // Gate and town
    { kind: 'decor', x: px(48), y: gy(48), sprite: 'prop.gate', back: true },
    { kind: 'trigger', x: px(48), y: gy(48), title: 'Feilheim', subtitle: 'The town of memories' },
    ...facade('hall', 53, gy(53), { area: 'hall', spawn: 'entry' }, 'Hall of Memories (About)'),
    { kind: 'lamp', ...at(61) },
    ...facade('library', 63, gy(63), { area: 'library', spawn: 'entry' }, 'Ancient Library (Skills)'),
    { kind: 'lamp', ...at(70) },
    ...facade('guild', 72, gy(72), { area: 'guild', spawn: 'entry' }, 'Guild Hall (Projects)'),
    { kind: 'lamp', ...at(80) },
    ...facade('forge', 82, gy(82)),
    {
      kind: 'npc',
      ...at(87),
      sprite: 'npc.smith',
      name: 'Blacksmith',
      flip: true,
      verb: 'Talk',
      lines: ['Every tool he carries was tempered at this forge. Have a look at the arsenal.'],
      panel: { kind: 'arsenal' },
    },
    { kind: 'decor', ...at(89), sprite: 'prop.anvil' },
    { kind: 'decor', ...at(91), sprite: 'prop.rack', back: true },
    { kind: 'decor', ...at(93), sprite: 'prop.barrel' },
    { kind: 'sign', ...at(97), sprite: 'prop.signpost', name: 'Signpost', verb: 'Read', lines: ['The Forgotten Road. Each milestone along it marks a step of the journey so far.'] },
    { kind: 'trigger', x: px(101), y: gy(101), title: 'The Forgotten Road', subtitle: 'Experience' },
    // The road: one milestone per journey entry, oldest first.
    ...journeySorted.map((j, i): EntityDef => ({
      kind: 'milestone',
      ...at(milestoneCols[i]),
      sprite: 'prop.milestone',
      id: j.id,
      name: j.period,
      panel: { kind: 'journey', id: j.id },
      verb: 'Read',
    })),
    { kind: 'decor', ...at(108), sprite: 'prop.deadtree', back: true },
    { kind: 'decor', ...at(113), sprite: 'prop.statue', back: true },
    { kind: 'lamp', ...at(116) },
    { kind: 'decor', ...at(122), sprite: 'prop.rock' },
    { kind: 'decor', ...at(126), sprite: 'prop.grave', back: true },
    { kind: 'decor', ...at(129), sprite: 'prop.deadtree', back: true },
    { kind: 'decor', ...at(133), sprite: 'prop.runestone' },
    { kind: 'lamp', ...at(137) },
    { kind: 'decor', ...at(141), sprite: 'prop.bones' },
    { kind: 'decor', ...at(144), sprite: 'prop.rock' },
    { kind: 'decor', ...at(147), sprite: 'prop.fern' },
    { kind: 'decor', ...at(150), sprite: 'prop.deadtree', back: true },
    { kind: 'decor', ...at(155), sprite: 'prop.grave', back: true },
    { kind: 'lamp', ...at(158) },
    { kind: 'decor', ...at(162), sprite: 'prop.mushroom' },
    { kind: 'decor', ...at(165), sprite: 'prop.deadtree', back: true },
    { kind: 'decor', ...at(168), sprite: 'prop.fern' },
    { kind: 'trigger', x: px(171), y: gy(171), title: 'The Bonfire', subtitle: 'Contact' },
    { kind: 'decor', ...at(176), sprite: 'prop.bush' },
    { kind: 'bonfire', ...at(184), panel: { kind: 'contact' }, verb: 'Rest' },
    { kind: 'sign', ...at(190), sprite: 'prop.signpost', name: 'Signpost', verb: 'Read', lines: ['You have reached the end of the road — for now. Rest at the bonfire to send word to Yones.'] },
    { kind: 'decor', ...at(195), sprite: 'prop.cross' },
  ];

  return {
    id: 'kingdom',
    name: 'The Awakening Grounds',
    subtitle: 'Home',
    cols,
    rows: ROWS,
    tiles: g.map((r) => r.join('')),
    outdoor: true,
    theme: 'kingdom',
    entities,
    spawns: {
      start: px(11),
      crypt: mausoleumX,
      hall: entities.find((e) => e.kind === 'door' && e.to?.area === 'hall')!.x,
      library: entities.find((e) => e.kind === 'door' && e.to?.area === 'library')!.x,
      guild: entities.find((e) => e.kind === 'door' && e.to?.area === 'guild')!.x,
      smith: px(85),
      road: px(103),
      bonfire: px(181),
    },
    landmarks: [
      { label: 'Awakening', x: px(11) },
      { label: 'Crypt', x: mausoleumX },
      { label: 'Hall', x: px(56) },
      { label: 'Library', x: px(66) },
      { label: 'Guild', x: px(75) },
      { label: 'Smith', x: px(87) },
      { label: 'Road', x: px(105) },
      { label: 'Bonfire', x: px(184) },
    ],
  };
}

// ── Interiors ─────────────────────────────────────────────────────────────
function room(id: AreaId, name: string, subtitle: string, cols: number, entities: (gy: number) => EntityDef[]): AreaDef {
  const g = grid(cols);
  fill(g, 0, cols - 1, 12, ROWS - 1, 'F');
  fill(g, 0, 0, 0, ROWS - 1, 'B');
  fill(g, cols - 1, cols - 1, 0, ROWS - 1, 'B');
  fill(g, 0, cols - 1, 0, 1, 'B');
  const gy = 12 * T;
  const back: EntityDef = { kind: 'door', x: px(2), y: gy, sprite: 'prop.door', to: { area: 'kingdom', spawn: id }, verb: 'Leave', back: true };
  return {
    id,
    name,
    subtitle,
    cols,
    rows: ROWS,
    tiles: g.map((r) => r.join('')),
    outdoor: false,
    theme: 'interior',
    entities: [back, ...entities(gy)],
    spawns: { entry: px(3) },
  };
}

function hall(): AreaDef {
  return room('hall', 'The Hall of Memories', 'About me', 29, (gy) => [
    { kind: 'torch', x: px(4) + 8, y: 8 * T },
    { kind: 'decor', x: px(7), y: gy - 40, sprite: 'prop.window', back: true },
    { kind: 'decor', x: px(10), y: gy - 56, sprite: 'prop.banner', back: true },
    { kind: 'wisp', x: px(8), y: gy - 18, sprite: 'prop.wisp', name: 'Memory', verb: 'Listen', lines: ['I am a memory of this hall. Let me tell you of the one who keeps it…'], panel: { kind: 'about' } },
    { kind: 'portrait', x: px(13), y: gy - 44, sprite: 'prop.portrait', name: 'Portrait', verb: 'Inspect', panel: { kind: 'about' }, back: true },
    { kind: 'decor', x: px(19), y: gy - 40, sprite: 'prop.window', back: true },
    { kind: 'decor', x: px(16), y: gy - 56, sprite: 'prop.banner', back: true },
    { kind: 'decor', x: px(22), y: gy - 56, sprite: 'prop.banner', back: true },
    { kind: 'decor', x: px(25), y: gy - 40, sprite: 'prop.window', back: true },
    { kind: 'pedestal', x: px(17), y: gy, sprite: 'prop.trophy', name: 'Expo Challenge trophy', verb: 'Inspect', panel: { kind: 'deed', id: 'expo' } },
    { kind: 'pedestal', x: px(20), y: gy, sprite: 'prop.trophy', name: 'CreativeArt trophy', verb: 'Inspect', panel: { kind: 'deed', id: 'expo-creativeart' } },
    { kind: 'pedestal', x: px(23), y: gy, sprite: 'prop.scroll', name: 'Certificate', verb: 'Inspect', panel: { kind: 'deed', id: 'google-cyber' } },
    { kind: 'pedestal', x: px(26), y: gy, sprite: 'prop.medal', name: 'Medal', verb: 'Inspect', panel: { kind: 'deed', id: 'microsoft-ai' } },
    { kind: 'torch', x: px(27) + 6, y: 8 * T },
  ]);
}

function library(): AreaDef {
  const branches = skillTree.map((b) => b.id);
  return room('library', 'The Ancient Library', 'Skills', 30, (gy) => [
    { kind: 'torch', x: px(4) + 8, y: 8 * T },
    { kind: 'npc', x: px(5), y: gy, sprite: 'npc.archivist', name: 'Archivist', verb: 'Talk', lines: ['Six tomes for six branches of craft. Each lists what he has studied — and the quests where it was put to use.'] },
    ...[7, 10, 13, 16, 19, 22, 25].map((c): EntityDef => ({ kind: 'decor', x: px(c) + 8, y: gy, sprite: 'prop.bookshelf', back: true })),
    ...branches.map((b, i): EntityDef => ({
      kind: 'lectern',
      x: px(8 + i * 3),
      y: gy,
      sprite: 'prop.lectern',
      id: b,
      name: skillTree[i].name,
      verb: 'Read',
      panel: { kind: 'skills', branch: b },
    })),
    { kind: 'decor', x: px(27), y: gy, sprite: 'prop.candles' },
    { kind: 'torch', x: px(28) + 6, y: 8 * T },
  ]);
}

function guild(): AreaDef {
  return room('guild', 'The Guild Hall', 'Projects', 26, (gy) => [
    { kind: 'torch', x: px(4) + 8, y: 8 * T },
    { kind: 'npc', x: px(6), y: gy, sprite: 'npc.guildmaster', name: 'Guild Master', verb: 'Talk', lines: ['Every quest he has taken is pinned to that board. The two trophies beside it are from his expo wins.'] },
    { kind: 'decor', x: px(9), y: gy - 56, sprite: 'prop.banner', back: true },
    { kind: 'board', x: px(12), y: gy, sprite: 'prop.questboard', name: 'Quest board', verb: 'Read', panel: { kind: 'quests' } },
    { kind: 'torch', x: px(14) + 8, y: 8 * T },
    { kind: 'decor', x: px(15), y: gy - 56, sprite: 'prop.banner', back: true },
    { kind: 'pedestal', x: px(17), y: gy, sprite: 'prop.trophy', name: 'Atlas trophy', verb: 'Inspect', panel: { kind: 'quests', focus: 'atlas' } },
    { kind: 'pedestal', x: px(19), y: gy, sprite: 'prop.trophy', name: 'Renate Online trophy', verb: 'Inspect', panel: { kind: 'quests', focus: 'renate-online' } },
    { kind: 'decor', x: px(21), y: gy, sprite: 'prop.rack', back: true },
    { kind: 'decor', x: px(23), y: gy, sprite: 'prop.rack', back: true },
    { kind: 'decor', x: px(24) + 4, y: gy, sprite: 'prop.barrel' },
  ]);
}

export function buildWorld(): Record<Exclude<AreaId, 'aurelheim'>, AreaDef> {
  return { kingdom: kingdom(), hall: hall(), library: library(), guild: guild(), crypt: crypt() };
}
