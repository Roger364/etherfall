import type { GameState, ResourceId } from './types';

export interface UnlockDef {
  nameKey: string;
  descKey: string;
  /** Multipliers applied to the listed resources. */
  output?: Partial<Record<ResourceId, number>>;
  /** Additive multiplier adjustment for food/water consumption. */
  lifeSupport?: number;
  /** Morale added at the start of each mission. */
  startMorale?: number;
}

export interface ScarDef {
  nameKey: string;
  descKey: string;
  output?: Partial<Record<ResourceId, number>>;
  lifeSupport?: number;
  /** Sols removed from every future mission window. */
  window?: number;
  startMorale?: number;
}

export const UNLOCKS: Record<string, UnlockDef> = {
  'orbital-logistics': {
    nameKey: 'unlock.orbitalLogistics.name',
    descKey: 'unlock.orbitalLogistics.desc',
    output: { metal: 1.08, crystal: 1.08 },
  },
  'xeno-archive': {
    nameKey: 'unlock.xenoArchive.name',
    descKey: 'unlock.xenoArchive.desc',
    output: { research: 1.12 },
  },
  'salvage-protocols': {
    nameKey: 'unlock.salvageProtocols.name',
    descKey: 'unlock.salvageProtocols.desc',
    output: { metal: 1.05, biomass: 1.05 },
  },
  'veteran-crew': {
    nameKey: 'unlock.veteranCrew.name',
    descKey: 'unlock.veteranCrew.desc',
    startMorale: 4,
  },
  'resonance-map': {
    nameKey: 'unlock.resonanceMap.name',
    descKey: 'unlock.resonanceMap.desc',
    output: { crystal: 1.15 },
  },
  'hydroponic-memory': {
    nameKey: 'unlock.hydroponicMemory.name',
    descKey: 'unlock.hydroponicMemory.desc',
    lifeSupport: -0.06,
  },
  'mycelial-network': {
    nameKey: 'unlock.mycelialNetwork.name',
    descKey: 'unlock.mycelialNetwork.desc',
    output: { food: 1.08, biomass: 1.08 },
    lifeSupport: -0.03,
  },
  'harmonic-core': {
    nameKey: 'unlock.harmonicCore.name',
    descKey: 'unlock.harmonicCore.desc',
    output: { research: 1.1, crystal: 1.08 },
  },
  'beacon-codex': {
    nameKey: 'unlock.beaconCodex.name',
    descKey: 'unlock.beaconCodex.desc',
    output: { research: 1.15 },
  },
};

export const SCARS: Record<string, ScarDef> = {
  'lost-cargo': {
    nameKey: 'scar.lostCargo.name',
    descKey: 'scar.lostCargo.desc',
    window: -1,
  },
  'broken-grid': {
    nameKey: 'scar.brokenGrid.name',
    descKey: 'scar.brokenGrid.desc',
    output: { metal: 0.92, crystal: 0.92 },
  },
  unrest: {
    nameKey: 'scar.unrest.name',
    descKey: 'scar.unrest.desc',
    startMorale: -6,
  },
  'tainted-water': {
    nameKey: 'scar.taintedWater.name',
    descKey: 'scar.taintedWater.desc',
    lifeSupport: 0.08,
  },
  'burnt-relay': {
    nameKey: 'scar.burntRelay.name',
    descKey: 'scar.burntRelay.desc',
    output: { research: 0.9 },
  },
  'root-rot': {
    nameKey: 'scar.rootRot.name',
    descKey: 'scar.rootRot.desc',
    output: { food: 0.92, biomass: 0.92 },
  },
  'fried-grid': {
    nameKey: 'scar.friedGrid.name',
    descKey: 'scar.friedGrid.desc',
    output: { research: 0.9, crystal: 0.95 },
  },
  'silent-choir': {
    nameKey: 'scar.silentChoir.name',
    descKey: 'scar.silentChoir.desc',
    startMorale: -8,
  },
};

export function addUnlock(s: GameState, id: string | undefined): boolean {
  if (!id || !UNLOCKS[id] || s.unlocks.includes(id)) return false;
  s.unlocks.push(id);
  return true;
}

export function addScar(s: GameState, id: string | undefined): boolean {
  if (!id || !SCARS[id] || s.scars.includes(id)) return false;
  s.scars.push(id);
  return true;
}

export function legacyOutputMultiplier(s: GameState, resource: ResourceId): number {
  let multiplier = 1;
  for (const id of s.unlocks) multiplier *= UNLOCKS[id]?.output?.[resource] ?? 1;
  for (const id of s.scars) multiplier *= SCARS[id]?.output?.[resource] ?? 1;
  return multiplier;
}

export function legacyLifeSupportMultiplier(s: GameState): number {
  let multiplier = 1;
  for (const id of s.unlocks) multiplier += UNLOCKS[id]?.lifeSupport ?? 0;
  for (const id of s.scars) multiplier += SCARS[id]?.lifeSupport ?? 0;
  return Math.max(0.5, multiplier);
}

export function legacyStartMorale(s: GameState): number {
  let morale = 0;
  for (const id of s.unlocks) morale += UNLOCKS[id]?.startMorale ?? 0;
  for (const id of s.scars) morale += SCARS[id]?.startMorale ?? 0;
  return morale;
}

export function legacyWindow(s: GameState): number {
  return s.scars.reduce((total, id) => total + (SCARS[id]?.window ?? 0), 0);
}
