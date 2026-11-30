import { BUILDINGS } from './data';
import type { GameState, ResourceId, Tile } from './types';

export type PlacementIssue =
  | 'unknown'
  | 'occupied'
  | 'rift'
  | 'landmark'
  | 'terrain'
  | 'tech'
  | 'doctrine'
  | 'unique'
  | 'poor';

const canPay = (s: GameState, cost: Partial<Record<ResourceId, number>>) =>
  Object.entries(cost).every(([key, value]) => s.resources[key as ResourceId] >= (value ?? 0));

/**
 * Single source of truth for placement rules.
 * The board highlights tiles and the reducer validates clicks through this
 * same function, so a highlighted tile can no longer be rejected silently.
 */
export function placementIssue(s: GameState, id: string, key: string): PlacementIssue | null {
  const def = BUILDINGS[id];
  const tile: Tile | undefined = s.tiles[key];
  if (!def || !tile) return 'unknown';
  if (tile.building) return 'occupied';
  if (tile.terrain === 'rift') return 'rift';
  if (tile.landmark && !tile.landmarkUsed) return 'landmark';
  if (def.terrain && !def.terrain.includes(tile.terrain)) return 'terrain';
  if (def.requiresTech && !s.techs.includes(def.requiresTech)) return 'tech';
  if (def.requiresDoctrine && s.doctrine !== def.requiresDoctrine) return 'doctrine';
  if (def.unique && Object.values(s.tiles).some((other) => other.building === def.id)) {
    return 'unique';
  }
  if (!canPay(s, def.cost)) return 'poor';
  return null;
}

export function canPlace(s: GameState, id: string, key: string): boolean {
  return placementIssue(s, id, key) === null;
}
