/** World data types for Adventure Mode. */

export type AreaId = 'kingdom' | 'hall' | 'library' | 'guild';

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
    | 'wisp';
  /** Position in pixels: x = centre, y = feet (bottom). */
  x: number;
  y: number;
  /** Atlas frame prefix, e.g. 'npc.elder' or 'prop.banner'. */
  sprite?: string;
  name?: string;
  lines?: string[];
  panel?: PanelRequest;
  /** Door target. */
  to?: { area: AreaId; spawn: string };
  /** Persistent id for chests / milestones. */
  id?: string;
  /** Title card text for triggers. */
  title?: string;
  subtitle?: string;
  /** Interaction verb shown in the hint. */
  verb?: string;
  flip?: boolean;
  /** Draw behind the tiles' entity layer (facades, windows). */
  back?: boolean;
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
  entities: EntityDef[];
  spawns: Record<string, number>;
  /** Locations for the minimap / fast travel (outdoor only). */
  landmarks?: Array<{ label: string; x: number }>;
}
