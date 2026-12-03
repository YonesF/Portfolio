/**
 * REALM II — AURELHEIM: THE KINGDOM BEFORE THE FALL
 *
 * A sweeping 300-column handcrafted outdoor pilgrimage from the sunlit valley
 * meadow up to the towering open-air marble courtyard of the Royal Palace:
 *
 *   AREA I   cols 0..55     The Sunlit Crossing    meadow, river bridge, peaceful opening → unprovoked knight
 *   AREA II  cols 56..115   The Royal Gardens      fountains, cherry blossoms, breakable barricade + hidden alcove, Sentinel
 *   AREA III cols 116..182  The Silent Kingdom     quiet intact town, market stalls, decrees, crimson-eyed portrait, Dawn Archers
 *   AREA IV  cols 183..242  The Crown's Approach   marble stairways, Aldric statues, pressure-plate gilded gate, Gilded Champion, final shrine
 *   AREA V   cols 243..299  The Sunlit Court       open-air marble royal courtyard under bright sky, ceremonial throne, King Aldric
 *
 * Tile legend (Aurelheim):
 *   .  air                 #  emerald grass/earth    P  white cobblestone road
 *   M  ivory royal marble  B  ivy-covered stone wall =  one-way marble ledge
 *   R  white stone bridge  W  flowing river water    F  waterfall cascade (backdrop)
 *   K  breakable royal barricade                     T  timed gilded gate (opened by pressure plate)
 *   G  Sunlit Court golden light barrier (closes during boss confrontation)
 */
import type { AreaDef, EntityDef } from '../world/types.ts';

const T = 16;
const ROWS = 15;
export const AU_COLS = 300;

const px = (col: number) => col * T + T / 2;
const top = (row: number) => row * T;

export const AURELHEIM_REGIONS: ReadonlyArray<readonly [number, string, string]> = [
  [0, 'The Sunlit Crossing', 'Meadow of the old road'],
  [56, 'The Royal Gardens', 'Perfection beneath the blossoms'],
  [116, 'The Silent Kingdom', 'Closed doors in broad daylight'],
  [183, "The Crown's Approach", 'Ascend toward the radiance'],
  [243, 'The Sunlit Court', ''],
];

/** Barricade definitions matching tile 'K' columns. */
export const AURELHEIM_BARRICADES = [
  { id: 'garden-barricade', col: 83, rows: [10, 11] as const },
  { id: 'market-barricade', col: 164, rows: [7, 8] as const },
] as const;

/** Timed pressure-plate gilded gate in Area IV (The Crown's Approach). */
export const AURELHEIM_TIMED_GATE = {
  plateCol: 204,
  plateRow: 10,
  gateCol: 213,
  rows: [6, 9] as const,
} as const;

export function buildAurelheim(): AreaDef {
  const g = Array.from({ length: ROWS }, () => Array<string>(AU_COLS).fill('.'));
  const fill = (x0: number, x1: number, y0: number, y1: number, ch: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = ch;
  };

  // No border columns: everything outside the map is already solid to physics (Game.solidAt),
  // and the camera stops at the edges, so the meadow and the court simply run to the frame
  // instead of ending in a full-height white wall.

  // ── AREA I: The Sunlit Crossing (cols 0..55) ──────────────────────────
  // Lush open emerald meadow at row 12, gentle river gorge at cols 18..26 spanned by white stone bridge!
  fill(0, 17, 12, 14, '#');
  fill(18, 26, 13, 14, 'W'); // clear sunlit flowing river beneath bridge
  fill(18, 26, 12, 12, 'R'); // white stone arched bridge deck (walkable)
  fill(27, 45, 12, 14, '#');
  // Cobblestone road starts after the crossing toward the gardens
  fill(35, 55, 12, 12, 'P');
  fill(35, 55, 13, 14, '#');
  // Gentle grassy terrace rise at col 48..55
  fill(49, 55, 11, 11, 'P');
  fill(49, 55, 12, 14, '#');

  // ── AREA II: The Royal Gardens (cols 56..115) ─────────────────────────
  fill(56, 76, 11, 11, 'P');
  fill(56, 76, 12, 14, '#');
  // Garden stream & stone bridge (cols 77..81)
  fill(77, 81, 12, 14, 'W');
  fill(77, 81, 11, 11, 'R');
  // Lower garden terrace with breakable royal barricade at col 83 (rows 9..11) + upper hidden garden alcove!
  fill(82, 115, 12, 14, '#');
  fill(82, 115, 12, 12, 'P');
  // Elevated stone garden wall & hidden balcony above the barricade (cols 79..90)
  fill(83, 83, 10, 11, 'K'); // breakable wooden/gold barricade!
  fill(83, 83, 8, 9, 'B');   // ivy-covered upper arch support (row 7 stays open to leap across!)
  fill(72, 74, 9, 9, '=');   // garden marble step ledge up
  fill(76, 79, 7, 7, '=');   // upper garden ledge over stream
  fill(84, 90, 7, 7, '=');   // hidden sunlit garden alcove with optional royal chest!
  fill(95, 99, 10, 10, '='); // tactical garden pergola ledge over fountain plaza
  fill(107, 115, 11, 11, 'P');
  fill(107, 115, 12, 14, '#');

  // ── AREA III: The Silent Kingdom (cols 116..182) ──────────────────────
  // Intact sunlit cobblestone town square & quiet streets
  fill(116, 182, 12, 12, 'P');
  fill(116, 182, 13, 14, '#');
  // Town terraces & market balcony perches (for Dawn Archers & hidden resistance note)
  fill(128, 132, 9, 9, '=');  // awning/balcony perch 1 (Archer vantage)
  fill(147, 152, 9, 9, '=');  // town balcony 2 (Archer vantage)
  fill(158, 161, 10, 10, '='); // step up to hidden resistance loft
  fill(162, 173, 9, 9, 'P');  // solid stone loft walkway
  fill(164, 164, 7, 8, 'K');  // breakable market barricade guarding hidden resistance note & treasure!
  fill(175, 182, 11, 11, 'P');
  fill(175, 182, 12, 14, '#');

  // ── AREA IV: The Crown's Approach (cols 183..242) ─────────────────────
  // Grand ascending ivory marble stairways rising toward the Royal Palace!
  fill(183, 194, 11, 11, 'M');
  fill(183, 194, 12, 14, 'B');
  fill(195, 219, 10, 10, 'M');
  fill(195, 219, 11, 14, 'B');
  // Timed gilded gate at col 213 (rows 6..9) with stone arch cap above (rows 3..5) and pressure plate at col 204!
  fill(213, 213, 3, 5, 'B');
  // The lintel rests on two palace pillars (decor at cols 212 & 214), so once the gate rises
  // its stone cap no longer hangs in mid-air. Far above anything the player can reach.
  fill(212, 214, 3, 3, 'B');
  fill(213, 213, 6, 9, 'T');
  // Raised archway balcony overlook
  fill(200, 202, 8, 8, '=');
  // Second marble stair flight to the Champion's terrace & final shrine
  fill(220, 242, 11, 11, 'M');
  fill(220, 242, 12, 14, 'B');

  // ── AREA V: The Sunlit Court (cols 243..298) ──────────────────────────
  // Immense, gleaming open-air ivory marble royal courtyard beneath bright blue sky!
  fill(243, AU_COLS - 1, 12, 12, 'M');
  fill(243, AU_COLS - 1, 13, 14, 'B');
  // Entrance & rear golden light barriers (cols 254 & 279 — tightly framed for dramatic duels!)
  fill(254, 254, 4, 11, 'G');
  fill(279, 279, 4, 11, 'G');
  // Ceremonial side marble ledges for tactical dodging during King Aldric's light magic
  fill(258, 260, 9, 9, '=');
  fill(272, 274, 9, 9, '=');

  const surface = (col: number) => {
    for (let r = 0; r < ROWS; r++) if ('#PMRB'.includes(g[r][col])) return r * T;
    return 12 * T;
  };
  const at = (col: number, row?: number) => ({ x: px(col), y: row !== undefined ? top(row) : surface(col) });
  const decor = (col: number, sprite: string, back = false, row?: number): EntityDef => ({
    kind: 'decor',
    ...at(col, row),
    sprite,
    back,
  });

  const entities: EntityDef[] = [
    // ── Region title triggers ──
    ...AURELHEIM_REGIONS.slice(1).map(
      ([col, title, subtitle]): EntityDef => ({
        kind: 'trigger',
        x: col * T,
        y: 0,
        title,
        subtitle,
      }),
    ),

    // ══ AREA I — The Sunlit Crossing (cols 1..55) ═════════════════════════
    decor(4, 'au.ruin-arch', true),
    decor(6, 'au.wheat', true),
    { kind: 'shrine', ...at(8), sprite: 'au.shrine', id: 'au-crossing', name: 'Sunlit Chalice', verb: 'Rest' },
    decor(10, 'au.oak', true),
    {
      kind: 'tablet',
      ...at(13),
      sprite: 'au.belongings',
      name: 'Abandoned Belongings',
      verb: 'Inspect',
      lines: [
        'A traveller’s pack left beside the road, still warm in the sun.',
        'A folded royal ribbon lies inside — torn cleanly in half.',
      ],
    },
    decor(15, 'au.cherry', true),
    decor(19, 'au.balustrade', true),
    decor(22, 'au.balustrade', true),
    decor(25, 'au.balustrade', true),
    decor(28, 'au.wheat', true),
    {
      kind: 'tablet',
      ...at(30),
      sprite: 'au.statue-broken',
      name: 'Defaced Statue',
      verb: 'Inspect',
      lines: [
        'An ivory statue of a knight who once stood beside the Crown.',
        'The face has been chiselled away. A single crimson petal rests on the plinth.',
      ],
    },
    decor(33, 'au.oak', true),
    // Peaceful stretch ends here: first Royal Swordsman patrols calmly, then attacks unprovoked (with fair telegraph)!
    { kind: 'foe', foe: 'rsword', ...at(41) },
    decor(44, 'au.cherry', true),
    {
      kind: 'tablet',
      ...at(47),
      sprite: 'au.decree',
      name: 'Royal Decree',
      verb: 'Read',
      lines: [
        'BY ORDER OF HIS MAJESTY KING ALDRIC THE RADIANT:',
        '“His Majesty brings peace. Doubt is the beginning of corruption.”',
      ],
    },
    decor(51, 'au.banner', true, 11),
    decor(54, 'au.ruin-arch', true, 11),

    // ══ AREA II — The Royal Gardens (cols 56..115) ════════════════════════
    decor(59, 'au.cherry', true),
    decor(63, 'au.banner', true),
    decor(66, 'au.fountain', true),
    { kind: 'foe', foe: 'rsword', ...at(69) },
    {
      kind: 'tablet',
      ...at(73),
      sprite: 'au.note',
      name: 'Dropped Letter',
      verb: 'Read',
      lines: [
        '“My brother marched to the palace three nights ago to ask why the gates were barred.”',
        '“The knights at the square told me I never had a brother.”',
      ],
    },
    decor(78, 'au.balustrade', true),
    decor(80, 'au.balustrade', true),
    // Hidden upper garden balcony chest (optional treasure + lore!)
    {
      kind: 'chest',
      ...at(88, 7),
      sprite: 'au.chest',
      id: 'au-garden-chest',
      verb: 'Open',
      lines: [
        'Inside the gilded box lies a tarnished sun-medallion — yours, from a life you nearly forgot.',
        'You were once a captain of this order. You tried to warn them.',
      ],
    },
    decor(87, 'au.cherry', true),
    // First Royal Sentinel: heavy shield-bearer patrolling the lower garden plaza
    { kind: 'foe', foe: 'rsent', ...at(92) },
    decor(98, 'au.fountain', true),
    decor(101, 'au.statue-king', true),
    { kind: 'foe', foe: 'rsword', ...at(104) },
    decor(106, 'au.oak', true),
    decor(109, 'au.banner', true),
    { kind: 'shrine', ...at(112), sprite: 'au.shrine', id: 'au-gardens', name: 'Garden Shrine', verb: 'Rest' },

    // ══ AREA III — The Silent Kingdom (cols 116..182) ═════════════════════
    decor(121, 'au.house-0', true),
    decor(124, 'au.stall', true),
    {
      kind: 'tablet',
      ...at(126),
      sprite: 'au.decree',
      name: 'Town Proclamation',
      verb: 'Read',
      lines: [
        '“Those who question the Crown threaten the light.”',
        '“There is no darkness within Aurelheim.”',
      ],
    },
    // First Dawn Archer perched on elevated awning/balcony!
    { kind: 'foe', foe: 'rarch', ...at(130, 9) },
    decor(134, 'au.house-1', true),
    { kind: 'foe', foe: 'rsword', ...at(138) },
    decor(142, 'au.stall', true),
    {
      kind: 'tablet',
      ...at(144),
      sprite: 'au.belongings',
      name: 'Shut Doorstep',
      verb: 'Inspect',
      lines: [
        'Every shutter in the street is bolted from within, though the sun is high.',
        'Scratched into the wood: “He promised us salvation. Why do the bells never ring?”',
      ],
    },
    decor(149, 'au.house-0', true),
    { kind: 'foe', foe: 'rarch', ...at(150, 9) },
    { kind: 'foe', foe: 'rsent', ...at(152) },
    // Crimson-Eyed Royal Portrait hanging in the silent plaza
    {
      kind: 'portrait',
      x: px(156),
      y: surface(156) - 24,
      sprite: 'au.portrait',
      name: 'Royal Portrait',
      verb: 'Inspect',
      back: true,
      lines: [
        'A ceremonial portrait of King Aldric the Radiant, gilded in sunlit gold.',
        'Every brushstroke looks benevolent — except the eyes. They burn with cold crimson light.',
      ],
    },
    decor(160, 'au.fountain', true),
    // Hidden resistance message & bonus flask behind breakable upper market barricade (col 164)
    {
      kind: 'tablet',
      ...at(168, 9),
      sprite: 'au.note',
      name: 'Resistance Note',
      verb: 'Read',
      lines: [
        '“To whoever remembers: the knights no longer defend the people. They defend only the Crown.”',
        '“Aldric’s light is a leash. If you climb to the Sunlit Court — do not trust his smile.”',
      ],
    },
    { kind: 'flask', ...at(171, 9), sprite: 'prop.flask' },
    decor(169, 'au.house-1', true),
    // On the street (row 12): at(172) alone found the loft walkway above, stranding this knight
    // at the loft's edge, pacing over the player's head with no way down.
    { kind: 'foe', foe: 'rsword', ...at(172, 12) },
    decor(176, 'au.banner', true),
    { kind: 'shrine', ...at(179), sprite: 'au.shrine', id: 'au-town', name: 'Square Shrine', verb: 'Rest' },

    // ══ AREA IV — The Crown's Approach (cols 183..242) ════════════════════
    decor(186, 'au.pillar', true),
    decor(189, 'au.statue-king', true),
    decor(192, 'au.banner', true),
    { kind: 'foe', foe: 'rsword', ...at(196) },
    decor(199, 'au.pillar', true),
    // Floor pressure plate opening the timed gilded gate at col 213!
    { kind: 'plate', ...at(204), sprite: 'au.plate', id: 'approach-plate', name: 'Royal Plate' },
    { kind: 'foe', foe: 'rarch', ...at(209) },
    decor(208, 'au.banner', true),
    // A checkpoint once the gilded gate is behind you: without it, every fall to the Champion
    // meant replaying the swordsman, the plate and the archer (playtests: 14 retries in a row).
    decor(212, 'au.pillar', true, 10),
    decor(214, 'au.pillar', true, 10),
    { kind: 'shrine', ...at(216), sprite: 'au.shrine', id: 'au-gate', name: 'Gilded Gate Shrine', verb: 'Rest' },
    decor(218, 'au.statue-king', true),
    {
      kind: 'tablet',
      ...at(219),
      sprite: 'au.decree',
      name: 'Palace Edict',
      verb: 'Read',
      lines: [
        '“Beyond this stair stands the Sunlit Court. Lay down your steel, and be made whole.”',
        'A whisper surfaces in your own memory: you refused to kneel once before.',
      ],
    },
    decor(222, 'au.pillar', true),
    // Elite Gilded Champion guarding the Palace threshold!
    { kind: 'foe', foe: 'rchamp', ...at(227) },
    decor(231, 'au.banner', true),
    decor(234, 'au.pillar', true),
    // Final optional resting point + healing flask right before King Aldric
    { kind: 'shrine', ...at(237), sprite: 'au.shrine', id: 'au-approach', name: 'Palace Threshold Shrine', verb: 'Rest' },
    { kind: 'flask', ...at(240), sprite: 'prop.flask' },

    // ══ AREA V — The Sunlit Court (cols 243..298) ═════════════════════════
    // Grand open-air ivory marble royal courtyard beneath bright sky!
    decor(249, 'au.pillar', true),
    decor(252, 'au.banner', true),
    decor(256, 'au.pillar', true),
    decor(259, 'au.balustrade', true),
    decor(263, 'au.banner', true),
    decor(266, 'au.balustrade', true),
    decor(271, 'au.throne', true),
    decor(275, 'au.banner', true),
    decor(278, 'au.pillar', true),
    // KING ALDRIC — The Radiant Sovereign awaits beneath the open sunlight!
    { kind: 'foe', foe: 'aldric', ...at(268) },
  ];

  return {
    id: 'aurelheim',
    name: 'The Sunlit Crossing',
    subtitle: 'Realm II — Aurelheim',
    cols: AU_COLS,
    rows: ROWS,
    tiles: g.map((r) => r.join('')),
    outdoor: true,
    theme: 'aurelheim',
    entities,
    spawns: {
      crossing: px(6),
      'au-crossing': px(8),
      'au-gardens': px(112),
      'au-town': px(179),
      'au-gate': px(216),
      'au-approach': px(237),
      court: px(255),
    },
    landmarks: [
      { label: 'Crossing', x: px(8) },
      { label: 'Gardens', x: px(66) },
      { label: 'Kingdom', x: px(140) },
      { label: 'Approach', x: px(204) },
      { label: 'Sunlit Court', x: px(266) },
    ],
    arena: { trigger: px(257), gates: [254, 279], rows: [4, 11] },
  };
}
