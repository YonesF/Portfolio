/**
 * The Hollow Crypt: an optional descent beneath the mausoleum. Nothing about
 * Yones is hidden down here; it is a short, handcrafted dungeon with the
 * rhythm rest → exploration → challenge → reward → rest → discovery → rest → boss.
 *
 *   A  Sanctuary of the First Flame   shrine, lore, the way back up
 *   B  Bone Corridor                  restless skeletons, urns
 *   C  Trial of Steps                 spike pit, crumbling slabs, a pendulum, a dash gap
 *   D  Broken Cloister                a shrine, open to the moon, cursed crows, a hollow wall
 *   E  Last Sanctuary                 shrine and an ember flask before the gate
 *   F  Guardian's Chamber             the Forgotten Guardian
 *   G  Reliquary                      the reward and the stair up
 *
 * Tile legend (in addition to areas.ts):
 *   C crumbling slab (one-way)   ^ spikes   t timed spikes
 *   X cracked wall (breakable)   G portcullis (closes during the fight)
 */
import type { AreaDef, EntityDef } from './types.ts';

const T = 16;
const ROWS = 15;
const COLS = 160;

const px = (col: number) => col * T + T / 2;
const top = (row: number) => row * T;

export function crypt(): AreaDef {
  const g = Array.from({ length: ROWS }, () => Array<string>(COLS).fill('.'));
  const fill = (x0: number, x1: number, y0: number, y1: number, ch: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = ch;
  };

  // Shell: vault, floor and end walls.
  fill(0, COLS - 1, 0, 1, 'B');
  fill(0, COLS - 1, 12, 14, '#');
  fill(0, 0, 0, 14, 'B');
  fill(COLS - 1, COLS - 1, 0, 14, 'B');

  // A · Sanctuary: a lower vault.
  fill(1, 18, 2, 2, 'B');

  // B · Bone Corridor: a raised dais and a low, crushing stretch of ceiling.
  fill(27, 31, 10, 11, '#');
  fill(35, 41, 2, 6, 'B');

  // C · Trial of Steps: a spike pit crossed on slabs, ledges and one pillar.
  fill(48, 71, 12, 13, '.');
  fill(48, 71, 13, 13, '^');
  fill(57, 58, 10, 14, '#');
  fill(49, 50, 11, 11, '=');
  fill(53, 54, 10, 10, 'C');
  fill(55, 56, 8, 8, 'C'); // up to the reward ledge
  fill(51, 54, 6, 6, '=');
  fill(61, 62, 10, 10, '=');
  fill(67, 68, 10, 10, '='); // across the dash gap
  fill(70, 71, 11, 11, 'C');
  fill(73, 74, 11, 11, 't');

  // D · Broken Cloister: the vault has fallen in; the moon looks down.
  fill(77, 101, 0, 1, '.');
  fill(76, 76, 0, 2, 'B');
  fill(75, 75, 0, 3, 'B');
  fill(102, 102, 0, 2, 'B');
  fill(82, 82, 10, 11, 'B');
  fill(92, 92, 9, 11, 'B');
  fill(90, 91, 10, 10, '=');
  fill(96, 97, 10, 10, '=');
  fill(99, 100, 8, 8, '=');
  fill(101, 102, 6, 6, '=');
  // The wall between the cloister and the last sanctuary, with a hollow patch.
  fill(103, 103, 0, 8, 'B');
  fill(103, 103, 3, 5, 'X');

  // E · Last Sanctuary under a heavy vault, with the ossuary hidden inside it.
  fill(104, 117, 0, 6, 'B');
  fill(104, 108, 3, 5, '.');

  // F · Guardian's Chamber between two portcullises.
  fill(118, 118, 0, 7, 'B');
  fill(118, 118, 8, 11, 'G');
  fill(121, 123, 10, 10, '=');
  fill(140, 142, 10, 10, '=');
  fill(145, 145, 0, 7, 'B');
  fill(145, 145, 8, 11, 'G');

  // G · Reliquary.
  fill(146, 158, 2, 4, 'B');

  const at = (col: number, row = 12) => ({ x: px(col), y: top(row) });
  const torch = (col: number, row = 8): EntityDef => ({ kind: 'torch', x: px(col), y: top(row) });
  const decor = (col: number, sprite: string, row = 12, back = false): EntityDef => ({ kind: 'decor', ...at(col, row), sprite, back });
  const chain = (col: number, fromRow: number, len: number): EntityDef => ({ kind: 'chain', x: px(col), y: top(fromRow), len });
  const urn = (col: number, group: string): EntityDef => ({ kind: 'urn', ...at(col), sprite: 'prop.urn', group });
  const glow = (col: number, sprite: string, radius: number, row = 12): EntityDef => ({ kind: 'decor', ...at(col, row), sprite, glow: [radius, 0.7] });

  const entities: EntityDef[] = [
    // A · Sanctuary of the First Flame
    { kind: 'door', ...at(3), sprite: 'prop.door', to: { area: 'kingdom', spawn: 'crypt' }, verb: 'Ascend', back: true },
    torch(2, 9),
    decor(4, 'prop.bones'),
    chain(6, 3, 40),
    {
      kind: 'tablet',
      ...at(8),
      sprite: 'prop.tablet',
      name: 'Worn tablet',
      verb: 'Read',
      lines: [
        'Here rest the Ember Order, who swore to hold the gate below until the last flame went out.',
        'The flame went out long ago. They are holding the gate still.',
      ],
    },
    glow(9, 'prop.mushroom', 18),
    { kind: 'shrine', ...at(12), sprite: 'prop.shrine', id: 'shrine1', name: 'Shrine of the First Flame', verb: 'Rest' },
    glow(15, 'prop.mushroom', 18),
    chain(16, 3, 56),
    torch(17, 9),

    // B · Bone Corridor
    decor(20, 'prop.grave', 12, true),
    urn(21, 'urns-a'),
    glow(22, 'prop.runestone', 14),
    decor(23, 'prop.bones'),
    { kind: 'foe', foe: 'skeleton', ...at(24), group: 'bones' },
    torch(25),
    decor(25, 'prop.fern'),
    urn(26, 'urns-a'),
    { kind: 'foe', foe: 'skeleton', ...at(29, 10), group: 'bones' },
    decor(30, 'prop.bones', 10),
    decor(32, 'prop.grave', 12, true),
    urn(33, 'urns-a'),
    decor(34, 'prop.statue', 12, true),
    decor(37, 'prop.bones'),
    { kind: 'foe', foe: 'skeleton', ...at(38), group: 'bones' },
    torch(39, 9),
    decor(40, 'prop.fern'),
    urn(41, 'urns-a'),
    glow(42, 'prop.mushroom', 18),
    { kind: 'foe', foe: 'skeleton', ...at(44), group: 'bones' },
    urn(45, 'urns-a'),
    {
      kind: 'tablet',
      ...at(46),
      sprite: 'prop.tablet',
      name: 'Warning tablet',
      verb: 'Read',
      lines: [
        'Beyond lies the Trial of Steps. The old stone remembers every weight and hates it — do not linger.',
        'Where the gap is too wide to leap, be swift: jump, then dash (L, C or Shift) mid-air.',
      ],
    },

    // C · Trial of Steps
    { kind: 'chest', ...at(52, 6), id: 'trial', relic: true, verb: 'Open' },
    chain(55, 2, 30),
    { kind: 'blade', x: 960, y: 30, sprite: 'prop.blade', len: 92, amp: 0.85, period: 2.2, offset: 0 },
    torch(64, 7),
    decor(73, 'prop.bones'),

    // D · Broken Cloister: a shrine where the trial ends, so a fall among the crows
    // does not send you back through the corridor and the trial again.
    { kind: 'shrine', ...at(76), sprite: 'prop.shrine', id: 'cloister', name: 'Shrine of the Fallen Vault', verb: 'Rest' },
    urn(78, 'urns-b'),
    decor(79, 'prop.grave', 12, true),
    glow(80, 'prop.runestone', 14),
    { kind: 'foe', foe: 'crow', x: px(82), y: top(10), group: 'crows' },
    decor(84, 'prop.grave', 12, true),
    decor(85, 'prop.swordstone'),
    { kind: 'foe', foe: 'skeleton', ...at(86), group: 'cloister' },
    decor(87, 'prop.grave', 12, true),
    urn(88, 'urns-b'),
    decor(89, 'prop.statue', 12, true),
    decor(91, 'prop.fern'),
    { kind: 'foe', foe: 'crow', x: px(92), y: top(9), group: 'crows' },
    decor(94, 'prop.grave', 12, true),
    { kind: 'foe', foe: 'skeleton', ...at(95), group: 'cloister' },
    glow(97, 'prop.mushroom', 18),
    urn(98, 'urns-b'),
    { kind: 'foe', foe: 'crow', x: px(99) + 8, y: top(8), group: 'crows' },
    decor(100, 'prop.fern'),

    // The ossuary behind the hollow wall.
    {
      kind: 'tablet',
      ...at(105, 6),
      sprite: 'prop.tablet',
      name: 'Hidden tablet',
      verb: 'Read',
      lines: ['You found the hollow wall. The Order kept its relics where only the curious would look — the same place the best bugs hide.'],
    },
    { kind: 'chest', ...at(107, 6), id: 'ossuary', relic: true, verb: 'Open' },
    decor(104, 'prop.bones', 6),

    // E · Last Sanctuary
    torch(106, 10),
    {
      kind: 'tablet',
      ...at(108),
      sprite: 'prop.tablet',
      name: 'Tablet by the gate',
      verb: 'Read',
      lines: [
        'The Guardian was the last of the Order. It does not hate you. It simply no longer remembers how to stop.',
        'When its sword rises, step away. When it drops low, it will charge — slip past it and let the wall do the rest.',
      ],
    },
    { kind: 'shrine', ...at(111), sprite: 'prop.shrine', id: 'shrine2', name: 'Last Shrine', verb: 'Rest' },
    { kind: 'flask', ...at(114), sprite: 'prop.flask' },
    torch(116, 10),

    // F · Guardian's Chamber
    torch(120),
    chain(124, 2, 48),
    chain(131, 2, 70),
    chain(138, 2, 52),
    { kind: 'foe', foe: 'guardian', ...at(137) },
    torch(143),

    // G · Reliquary
    torch(147, 10),
    {
      kind: 'tablet',
      ...at(149),
      sprite: 'prop.tablet',
      name: 'Last tablet',
      verb: 'Read',
      lines: [
        'Rest now, Guardian. The gate is held.',
        'And you, wanderer: thank you for exploring this far. The stair leads back up to the Awakening Grounds.',
      ],
    },
    decor(150, 'prop.candles'),
    { kind: 'chest', ...at(152), id: 'reliquary', relic: true, verb: 'Open' },
    torch(154, 10),
    { kind: 'door', ...at(156), sprite: 'prop.door', to: { area: 'kingdom', spawn: 'crypt' }, verb: 'Ascend', back: true },
  ];

  return {
    id: 'crypt',
    name: 'The Hollow Crypt',
    subtitle: 'An optional descent',
    cols: COLS,
    rows: ROWS,
    tiles: g.map((r) => r.join('')),
    outdoor: false,
    theme: 'crypt',
    entities,
    spawns: { entry: px(5), shrine1: px(12), cloister: px(76), shrine2: px(111), portal: px(136), exit: px(155) },
    dark: 0.66,
    groups: { bones: 3, 'urns-a': 3, crows: 2, cloister: 1, 'urns-b': 2 },
    sky: [77, 101],
    arena: { trigger: px(121), gates: [118, 145], rows: [8, 11] },
  };
}

/** Region names for the HUD and title cards, by column. */
export const CRYPT_REGIONS: Array<[number, string, string]> = [
  [0, 'Sanctuary of the First Flame', 'Rest'],
  [19, 'The Bone Corridor', 'The dead are restless'],
  [47, 'The Trial of Steps', 'Do not linger'],
  [75, 'The Broken Cloister', 'Under the moon'],
  [103, 'The Last Sanctuary', 'Rest before the gate'],
  [118, "The Guardian's Chamber", ''],
  [146, 'The Reliquary', 'The reward'],
];

