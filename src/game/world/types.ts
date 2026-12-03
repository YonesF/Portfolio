/** World data types for Adventure Mode. */

export type AreaId = 'kingdom' | 'hall' | 'library' | 'guild' | 'crypt' | 'aurelheim';

export type FoeKind =
  | 'skeleton'
  | 'crow'
  | 'guardian'
  | 'dummy'
  | 'rsword'
  | 'rsent'
  | 'rarch'
  | 'rchamp'
  | 'aldric';

export type PanelRequest =
  | { kind: 'about' }
  | { kind: 'deed'; id: string }
  | { kind: 'skills'; branch: string }
  | { kind: 'quests'; focus?: string }
  | { kind: 'journey'; id: string }
  | { kind: 'arsenal' }
  | { kind: 'contact' }
  | { kind: 'loot'; id: string };

export interface EntityDef {
  kind:
    | 'npc'
    | 'sign'
    | 'door'
    | 'chest'
    | 'bonfire'
    | 'milestone'
    | 'lectern'
    | 'board'
    | 'pedestal'
    | 'portrait'
    | 'decor'
    | 'torch'
    | 'lamp'
    | 'facade'
    | 'trigger'
    | 'crow'
    | 'wisp'
    // Adventure: the crypt
    | 'shrine'
    | 'tablet'
    | 'urn'
    | 'flask'
    | 'foe'
    | 'blade'
    | 'chain'
    // Realm II: portal & Aurelheim interactive props
    | 'portal'
    | 'plate';
  /** Position in pixels: x = centre, y = feet (bottom). Chains and blades hang from (x, y). */
  x: number;
  y: number;
  /** Atlas frame prefix, e.g. 'npc.elder' or 'prop.banner'. */
  sprite?: string;
  name?: string;
  lines?: string[];
  panel?: PanelRequest;
  /** Door target. */
  to?: { area: AreaId; spawn: string };
  /** Persistent id for chests / milestones / shrines. */
  id?: string;
  /** Title card text for triggers. */
  title?: string;
  subtitle?: string;
  /** Interaction verb shown in the hint. */
  verb?: string;
  flip?: boolean;
  /** Draw behind the tiles' entity layer (facades, windows). */
  back?: boolean;
  /** Which foe stands here. */
  foe?: FoeKind;
  /** Random spawn group: only some members of a group appear on each descent. */
  group?: string;
  /** A chest holding one of the crypt's relics. */
  relic?: boolean;
  /** Light in the dark: radius and strength. */
  glow?: readonly [number, number];
  /** Chain length or pendulum length in pixels. */
  len?: number;
  /** Pendulum swing (radians either side), period (s) and phase (0..1). */
  amp?: number;
  period?: number;
  offset?: number;
}

export interface AreaDef {
  id: AreaId;
  name: string;
  subtitle: string;
  cols: number;
  rows: number;
  /** One string per row; see tile legend in areas.ts. */
  tiles: string[];
  outdoor: boolean;
  /** Which tile art and backdrop to use. */
  theme: 'kingdom' | 'interior' | 'crypt' | 'aurelheim';
  entities: EntityDef[];
  spawns: Record<string, number>;
  /** Locations for the minimap / fast travel (outdoor only). */
  landmarks?: Array<{ label: string; x: number }>;
  /** Darkness of the lighting overlay (0 = none). */
  dark?: number;
  /** How many members of each random spawn group appear per descent. */
  groups?: Record<string, number>;
  /** Column range open to the night sky. */
  sky?: readonly [number, number];
  /** The boss arena: the player crossing `trigger` (px) closes the gates (columns) over `rows`. */
  arena?: { trigger: number; gates: readonly [number, number]; rows: readonly [number, number] };
}
