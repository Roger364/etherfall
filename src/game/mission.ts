import { countBuilding, levelOf } from './data';
import { difficultyFor } from './difficulty';
import { legacyWindow } from './legacy';
import type {
  GameState,
  MissionId,
  MissionState,
  ResourceId,
  ThreatState,
} from './types';

interface MissionStepDef {
  id: string;
  titleKey: string;
  hintKey: string;
  test: (s: GameState) => boolean;
}

export interface MissionModifierDef {
  id: string;
  nameKey: string;
  descKey: string;
  output?: number;
  lifeSupport?: number;
  eventInterval?: number;
  window?: number;
}

interface MissionCrisisDef {
  titleKey: string;
  leadKey: string;
  resource: ResourceId;
  /** Minimum defense needed to make the risky attempt succeed. */
  threshold: number;
}

interface MissionDef {
  eyebrowKey: string;
  titleKey: string;
  briefKey: (s: GameState) => string;
  rewardKey: (s: GameState) => string;
  startLogKey: string;
  startToastKey?: string;
  completeLogKey: string;
  completeToastKey: string;
  failLogKey: string;
  failToastKey: string;
  doneNoteKey: string;
  failedNoteKey: string;
  window: number;
  hasChoice: boolean;
  extraction: boolean;
  modifierPool: string[];
  unlock?: string | ((s: GameState) => string | undefined);
  scar?: string;
  crisis?: MissionCrisisDef;
  reward?: (s: GameState) => Partial<Record<ResourceId, number>>;
  steps: (s: GameState) => MissionStepDef[];
}

/** Campaign order; operations are repeatable and come after the campaign. */
export const CAMPAIGN_ORDER: MissionId[] = [
  'first-breath',
  'glass-flesh',
  'firefly-ball',
  'crystal-heist',
  'root-cathedral',
  'machine-choir',
  'last-dawn',
];

export const MISSION_MODIFIERS: Record<string, MissionModifierDef> = {
  'clear-skies': {
    id: 'clear-skies',
    nameKey: 'modifier.clearSkies.name',
    descKey: 'modifier.clearSkies.desc',
  },
  'ash-fall': {
    id: 'ash-fall',
    nameKey: 'modifier.ashFall.name',
    descKey: 'modifier.ashFall.desc',
    output: 0.9,
    lifeSupport: 1.1,
    eventInterval: 0.85,
  },
  'spore-bloom': {
    id: 'spore-bloom',
    nameKey: 'modifier.sporeBloom.name',
    descKey: 'modifier.sporeBloom.desc',
    output: 1.12,
    lifeSupport: 1.08,
    eventInterval: 1.1,
  },
  blackout: {
    id: 'blackout',
    nameKey: 'modifier.blackout.name',
    descKey: 'modifier.blackout.desc',
    output: 0.85,
    eventInterval: 0.8,
  },
  'long-night': {
    id: 'long-night',
    nameKey: 'modifier.longNight.name',
    descKey: 'modifier.longNight.desc',
    output: 0.9,
    eventInterval: 0.9,
  },
  'rich-vein': {
    id: 'rich-vein',
    nameKey: 'modifier.richVein.name',
    descKey: 'modifier.richVein.desc',
    output: 1.08,
    lifeSupport: 1.05,
  },
  lockdown: {
    id: 'lockdown',
    nameKey: 'modifier.lockdown.name',
    descKey: 'modifier.lockdown.desc',
    output: 0.95,
    lifeSupport: 1.15,
    window: -1,
  },
};

const MODIFIER_POOLS: Record<MissionId, string[]> = {
  'first-breath': ['clear-skies'],
  'glass-flesh': ['ash-fall', 'spore-bloom'],
  'firefly-ball': ['blackout', 'long-night'],
  'crystal-heist': ['rich-vein', 'lockdown'],
  'root-cathedral': ['spore-bloom', 'rich-vein'],
  'machine-choir': ['blackout', 'lockdown'],
  'last-dawn': ['long-night', 'ash-fall'],
  operation: ['ash-fall', 'spore-bloom', 'blackout', 'long-night', 'rich-vein', 'lockdown'],
};

const FIRST_BREATH_STEPS: MissionStepDef[] = [
  {
    id: 'grid',
    titleKey: 'mission.step.grid.title',
    hintKey: 'mission.step.grid.hint',
    test: (s) => s.objectives.includes('solar'),
  },
  {
    id: 'harvest',
    titleKey: 'mission.step.harvest.title',
    hintKey: 'mission.step.harvest.hint',
    test: (s) => s.objectives.includes('bio'),
  },
  {
    id: 'water',
    titleKey: 'mission.step.water.title',
    hintKey: 'mission.step.water.hint',
    test: (s) => s.objectives.includes('water'),
  },
  {
    id: 'dawn',
    titleKey: 'mission.step.dawn.title',
    hintKey: 'mission.step.dawn.hint',
    test: (s) => s.sol >= 2,
  },
];

const GLASS_FLESH_STEPS = (s: GameState): MissionStepDef[] => {
  if (s.doctrine === 'orbital') {
    return [
      {
        id: 'mine',
        titleKey: 'mission.2.step.mine.title',
        hintKey: 'mission.2.step.mine.hint',
        test: (state) => countBuilding(state, 'iron_mine') > 0,
      },
      {
        id: 'metal',
        titleKey: 'mission.2.step.metal.title',
        hintKey: 'mission.2.step.metal.hint',
        test: (state) => state.resources.metal >= 220,
      },
      {
        id: 'population',
        titleKey: 'mission.2.step.pop.title',
        hintKey: 'mission.2.step.pop.hint',
        test: (state) => state.population >= 6,
      },
    ];
  }

  if (s.doctrine === 'xeno') {
    return [
      {
        id: 'lab',
        titleKey: 'mission.2.step.lab.title',
        hintKey: 'mission.2.step.lab.hint',
        test: (state) => countBuilding(state, 'lab') > 0,
      },
      {
        id: 'research',
        titleKey: 'mission.2.step.research.title',
        hintKey: 'mission.2.step.research.hint',
        test: (state) => state.resources.research >= 90,
      },
      {
        id: 'biomass',
        titleKey: 'mission.2.step.biomass.title',
        hintKey: 'mission.2.step.biomass.hint',
        test: (state) => state.resources.biomass >= 120,
      },
    ];
  }

  return [
    {
      id: 'lab',
      titleKey: 'mission.2.step.lab.title',
      hintKey: 'mission.2.step.neutralLab.hint',
      test: (state) => countBuilding(state, 'lab') > 0,
    },
    {
      id: 'population',
      titleKey: 'mission.2.step.pop.title',
      hintKey: 'mission.2.step.pop.hint',
      test: (state) => state.population >= 6,
    },
    {
      id: 'metal',
      titleKey: 'mission.2.step.metal.title',
      hintKey: 'mission.2.step.neutralMetal.hint',
      test: (state) => state.resources.metal >= 150,
    },
  ];
};

const FIREFLY_BALL_STEPS: MissionStepDef[] = [
  {
    id: 'lights',
    titleKey: 'mission.3.step.lights.title',
    hintKey: 'mission.3.step.lights.hint',
    test: (s) => countBuilding(s, 'solar_array') + countBuilding(s, 'wind_turbine') >= 3,
  },
  {
    id: 'feast',
    titleKey: 'mission.3.step.feast.title',
    hintKey: 'mission.3.step.feast.hint',
    test: (s) => s.resources.food >= 120,
  },
  {
    id: 'mood',
    titleKey: 'mission.3.step.mood.title',
    hintKey: 'mission.3.step.mood.hint',
    test: (s) => s.morale >= 75,
  },
];

const CRYSTAL_HEIST_STEPS: MissionStepDef[] = [
  {
    id: 'crew',
    titleKey: 'mission.4.step.crew.title',
    hintKey: 'mission.4.step.crew.hint',
    test: (s) => s.population >= 8,
  },
  {
    id: 'drill',
    titleKey: 'mission.4.step.drill.title',
    hintKey: 'mission.4.step.drill.hint',
    test: (s) => countBuilding(s, 'crystal_harvester') >= 2,
  },
  {
    id: 'haul',
    titleKey: 'mission.4.step.haul.title',
    hintKey: 'mission.4.step.haul.hint',
    test: (s) => s.resources.crystal >= 180,
  },
];

const upgradedAtLeast = (s: GameState, count: number) =>
  Object.values(s.tiles).filter((tile) => tile.building && levelOf(tile) >= 2).length >= count;

const ROOT_CATHEDRAL_STEPS: MissionStepDef[] = [
  {
    id: 'canopy',
    titleKey: 'mission.5.step.canopy.title',
    hintKey: 'mission.5.step.canopy.hint',
    test: (s) => countBuilding(s, 'habitat') >= 2,
  },
  {
    id: 'gardens',
    titleKey: 'mission.5.step.gardens.title',
    hintKey: 'mission.5.step.gardens.hint',
    test: (s) => countBuilding(s, 'hydroponics') >= 2,
  },
  {
    id: 'weave',
    titleKey: 'mission.5.step.weave.title',
    hintKey: 'mission.5.step.weave.hint',
    test: (s) => upgradedAtLeast(s, 4),
  },
  {
    id: 'sap',
    titleKey: 'mission.5.step.sap.title',
    hintKey: 'mission.5.step.sap.hint',
    test: (s) => s.resources.water >= 120,
  },
];

const MACHINE_CHOIR_STEPS: MissionStepDef[] = [
  {
    id: 'city',
    titleKey: 'mission.6.step.city.title',
    hintKey: 'mission.6.step.city.hint',
    test: (s) => Object.values(s.tiles).filter((tile) => tile.building).length >= 12,
  },
  {
    id: 'upgrades',
    titleKey: 'mission.6.step.upgrades.title',
    hintKey: 'mission.6.step.upgrades.hint',
    test: (s) => upgradedAtLeast(s, 4),
  },
  {
    id: 'choir',
    titleKey: 'mission.6.step.choir.title',
    hintKey: 'mission.6.step.choir.hint',
    test: (s) => s.techs.length >= 9,
  },
  {
    id: 'shield',
    titleKey: 'mission.6.step.shield.title',
    hintKey: 'mission.6.step.shield.hint',
    test: (s) => s.defense >= 22,
  },
];

const LAST_DAWN_STEPS: MissionStepDef[] = [
  {
    id: 'archive',
    titleKey: 'mission.7.step.archive.title',
    hintKey: 'mission.7.step.archive.hint',
    test: (s) => countBuilding(s, 'archive_vault') > 0,
  },
  {
    id: 'memory',
    titleKey: 'mission.7.step.memory.title',
    hintKey: 'mission.7.step.memory.hint',
    test: (s) => s.techs.length >= 12,
  },
  {
    id: 'shield',
    titleKey: 'mission.7.step.shield.title',
    hintKey: 'mission.7.step.shield.hint',
    test: (s) => s.defense >= 25,
  },
  {
    id: 'people',
    titleKey: 'mission.7.step.people.title',
    hintKey: 'mission.7.step.people.hint',
    test: (s) => s.population >= 10,
  },
];

const OPERATION_STEPS: MissionStepDef[] = [
  {
    id: 'crew',
    titleKey: 'mission.operation.step.crew.title',
    hintKey: 'mission.operation.step.crew.hint',
    test: (s) => s.population >= 8,
  },
  {
    id: 'reserve',
    titleKey: 'mission.operation.step.reserve.title',
    hintKey: 'mission.operation.step.reserve.hint',
    test: (s) => s.resources.crystal >= 140,
  },
  {
    id: 'shield',
    titleKey: 'mission.operation.step.shield.title',
    hintKey: 'mission.operation.step.shield.hint',
    test: (s) => s.defense >= 10,
  },
  {
    id: 'hold',
    titleKey: 'mission.operation.step.hold.title',
    hintKey: 'mission.operation.step.hold.hint',
    test: (s) => s.sol >= s.mission.startSol + 2,
  },
];

const MISSIONS: Record<MissionId, MissionDef> = {
  'first-breath': {
    eyebrowKey: 'mission.eyebrow',
    titleKey: 'mission.title',
    briefKey: () => 'mission.briefLead',
    rewardKey: () => 'mission.reward',
    startLogKey: 'mission.startLog',
    completeLogKey: 'mission.completeLog',
    completeToastKey: 'mission.completeToast',
    failLogKey: 'mission.failLog',
    failToastKey: 'mission.failToast',
    doneNoteKey: 'mission.doneNote',
    failedNoteKey: 'mission.failedNote',
    window: 3,
    hasChoice: true,
    extraction: false,
    modifierPool: MODIFIER_POOLS['first-breath'],
    scar: 'lost-cargo',
    steps: () => FIRST_BREATH_STEPS,
  },
  'glass-flesh': {
    eyebrowKey: 'mission.2.eyebrow',
    titleKey: 'mission.2.title',
    briefKey: (s) =>
      s.doctrine === 'orbital'
        ? 'mission.2.brief.orbital'
        : s.doctrine === 'xeno'
          ? 'mission.2.brief.xeno'
          : 'mission.2.brief.neutral',
    rewardKey: (s) =>
      s.doctrine === 'orbital'
        ? 'mission.2.reward.orbital'
        : s.doctrine === 'xeno'
          ? 'mission.2.reward.xeno'
          : 'mission.2.reward.neutral',
    startLogKey: 'mission.2.startLog',
    startToastKey: 'mission.2.startToast',
    completeLogKey: 'mission.2.completeLog',
    completeToastKey: 'mission.2.completeToast',
    failLogKey: 'mission.2.failLog',
    failToastKey: 'mission.2.failToast',
    doneNoteKey: 'mission.2.doneNote',
    failedNoteKey: 'mission.2.failedNote',
    window: 4,
    hasChoice: false,
    extraction: true,
    modifierPool: MODIFIER_POOLS['glass-flesh'],
    unlock: 'salvage-protocols',
    scar: 'broken-grid',
    crisis: {
      titleKey: 'mission.2.crisis.title',
      leadKey: 'mission.2.crisis.lead',
      resource: 'metal',
      threshold: 8,
    },
    reward: (s) =>
      s.doctrine === 'orbital'
        ? { metal: 100, crystal: 40, food: 30 }
        : s.doctrine === 'xeno'
          ? { research: 60, biomass: 40, water: 25 }
          : { metal: 50, research: 50 },
    steps: GLASS_FLESH_STEPS,
  },
  'firefly-ball': {
    eyebrowKey: 'mission.3.eyebrow',
    titleKey: 'mission.3.title',
    briefKey: () => 'mission.3.brief',
    rewardKey: () => 'mission.3.reward',
    startLogKey: 'mission.3.startLog',
    startToastKey: 'mission.3.startToast',
    completeLogKey: 'mission.3.completeLog',
    completeToastKey: 'mission.3.completeToast',
    failLogKey: 'mission.3.failLog',
    failToastKey: 'mission.3.failToast',
    doneNoteKey: 'mission.3.doneNote',
    failedNoteKey: 'mission.3.failedNote',
    window: 4,
    hasChoice: false,
    extraction: true,
    modifierPool: MODIFIER_POOLS['firefly-ball'],
    unlock: (s) =>
      s.mission.crisis === 'attempt' && s.mission.crisisOutcome === 'success'
        ? 'hydroponic-memory'
        : 'veteran-crew',
    scar: 'unrest',
    crisis: {
      titleKey: 'mission.3.crisis.title',
      leadKey: 'mission.3.crisis.lead',
      resource: 'research',
      threshold: 10,
    },
    reward: () => ({ food: 80, water: 50, crystal: 40 }),
    steps: () => FIREFLY_BALL_STEPS,
  },
  'crystal-heist': {
    eyebrowKey: 'mission.4.eyebrow',
    titleKey: 'mission.4.title',
    briefKey: () => 'mission.4.brief',
    rewardKey: () => 'mission.4.reward',
    startLogKey: 'mission.4.startLog',
    startToastKey: 'mission.4.startToast',
    completeLogKey: 'mission.4.completeLog',
    completeToastKey: 'mission.4.completeToast',
    failLogKey: 'mission.4.failLog',
    failToastKey: 'mission.4.failToast',
    doneNoteKey: 'mission.4.doneNote',
    failedNoteKey: 'mission.4.failedNote',
    window: 4,
    hasChoice: false,
    extraction: true,
    modifierPool: MODIFIER_POOLS['crystal-heist'],
    unlock: 'resonance-map',
    scar: 'tainted-water',
    crisis: {
      titleKey: 'mission.4.crisis.title',
      leadKey: 'mission.4.crisis.lead',
      resource: 'crystal',
      threshold: 12,
    },
    reward: () => ({ metal: 120, crystal: 50, research: 60 }),
    steps: () => CRYSTAL_HEIST_STEPS,
  },
  'root-cathedral': {
    eyebrowKey: 'mission.5.eyebrow',
    titleKey: 'mission.5.title',
    briefKey: () => 'mission.5.brief',
    rewardKey: () => 'mission.5.reward',
    startLogKey: 'mission.5.startLog',
    startToastKey: 'mission.5.startToast',
    completeLogKey: 'mission.5.completeLog',
    completeToastKey: 'mission.5.completeToast',
    failLogKey: 'mission.5.failLog',
    failToastKey: 'mission.5.failToast',
    doneNoteKey: 'mission.5.doneNote',
    failedNoteKey: 'mission.5.failedNote',
    window: 4,
    hasChoice: false,
    extraction: true,
    modifierPool: MODIFIER_POOLS['root-cathedral'],
    unlock: 'mycelial-network',
    scar: 'root-rot',
    crisis: {
      titleKey: 'mission.crisis.title',
      leadKey: 'mission.crisis.lead',
      resource: 'water',
      threshold: 14,
    },
    reward: () => ({ food: 100, water: 70, biomass: 50 }),
    steps: () => ROOT_CATHEDRAL_STEPS,
  },
  'machine-choir': {
    eyebrowKey: 'mission.6.eyebrow',
    titleKey: 'mission.6.title',
    briefKey: () => 'mission.6.brief',
    rewardKey: () => 'mission.6.reward',
    startLogKey: 'mission.6.startLog',
    startToastKey: 'mission.6.startToast',
    completeLogKey: 'mission.6.completeLog',
    completeToastKey: 'mission.6.completeToast',
    failLogKey: 'mission.6.failLog',
    failToastKey: 'mission.6.failToast',
    doneNoteKey: 'mission.6.doneNote',
    failedNoteKey: 'mission.6.failedNote',
    window: 5,
    hasChoice: false,
    extraction: true,
    modifierPool: MODIFIER_POOLS['machine-choir'],
    unlock: 'harmonic-core',
    scar: 'fried-grid',
    crisis: {
      titleKey: 'mission.crisis.title',
      leadKey: 'mission.crisis.lead',
      resource: 'metal',
      threshold: 16,
    },
    reward: () => ({ metal: 150, crystal: 90, research: 70 }),
    steps: () => MACHINE_CHOIR_STEPS,
  },
  'last-dawn': {
    eyebrowKey: 'mission.7.eyebrow',
    titleKey: 'mission.7.title',
    briefKey: () => 'mission.7.brief',
    rewardKey: () => 'mission.7.reward',
    startLogKey: 'mission.7.startLog',
    startToastKey: 'mission.7.startToast',
    completeLogKey: 'mission.7.completeLog',
    completeToastKey: 'mission.7.completeToast',
    failLogKey: 'mission.7.failLog',
    failToastKey: 'mission.7.failToast',
    doneNoteKey: 'mission.7.doneNote',
    failedNoteKey: 'mission.7.failedNote',
    window: 5,
    hasChoice: false,
    extraction: true,
    modifierPool: MODIFIER_POOLS['last-dawn'],
    unlock: 'beacon-codex',
    scar: 'silent-choir',
    crisis: {
      titleKey: 'mission.crisis.title',
      leadKey: 'mission.crisis.lead',
      resource: 'crystal',
      threshold: 18,
    },
    reward: () => ({ research: 120, crystal: 100, food: 80 }),
    steps: () => LAST_DAWN_STEPS,
  },
  operation: {
    eyebrowKey: 'mission.operation.eyebrow',
    titleKey: 'mission.operation.title',
    briefKey: () => 'mission.operation.brief',
    rewardKey: () => 'mission.operation.reward',
    startLogKey: 'mission.operation.startLog',
    startToastKey: 'mission.operation.startToast',
    completeLogKey: 'mission.operation.completeLog',
    completeToastKey: 'mission.operation.completeToast',
    failLogKey: 'mission.operation.failLog',
    failToastKey: 'mission.operation.failToast',
    doneNoteKey: 'mission.operation.doneNote',
    failedNoteKey: 'mission.operation.failedNote',
    window: 4,
    hasChoice: false,
    extraction: true,
    modifierPool: MODIFIER_POOLS.operation,
    unlock: 'orbital-logistics',
    scar: 'burnt-relay',
    crisis: {
      titleKey: 'mission.operation.crisis.title',
      leadKey: 'mission.operation.crisis.lead',
      resource: 'research',
      threshold: 10,
    },
    reward: () => ({ metal: 90, crystal: 60, research: 50 }),
    steps: () => OPERATION_STEPS,
  },
};

function hash(value: string) {
  let result = 2166136261;
  for (const char of value) result = Math.imul(result ^ char.charCodeAt(0), 16777619);
  return result >>> 0;
}

export function modifierFor(id: MissionId, seed: number, startSol: number): string {
  const pool = MODIFIER_POOLS[id] ?? MODIFIER_POOLS['first-breath'];
  return pool[hash(`${seed}:${id}:${startSol}`) % pool.length];
}

export function missionDef(s: GameState) {
  return MISSIONS[s.mission.id] ?? MISSIONS['first-breath'];
}

export function missionModifier(s: GameState): MissionModifierDef | null {
  return s.mission.modifier ? MISSION_MODIFIERS[s.mission.modifier] ?? null : null;
}

export function nextMissionId(id: MissionId): MissionId | null {
  if (id === 'operation') return null;
  const index = CAMPAIGN_ORDER.indexOf(id);
  return index >= 0 ? CAMPAIGN_ORDER[index + 1] ?? null : null;
}

export function isCampaignFinal(id: MissionId): boolean {
  return CAMPAIGN_ORDER[CAMPAIGN_ORDER.length - 1] === id;
}

/** The colony earned the right to stay only after the last chapter succeeded. */
export function campaignComplete(s: GameState): boolean {
  return (
    s.unlocks.includes('beacon-codex') ||
    (s.mission.id === 'last-dawn' && s.mission.status === 'complete')
  );
}

export function isMissionDecision(status: string): boolean {
  return status === 'choice' || status === 'crisis' || status === 'extract';
}

export function missionProgress(s: GameState) {
  const steps = missionDef(s)
    .steps(s)
    .map(({ test, ...step }) => ({ ...step, done: test(s) }));
  return {
    done: steps.filter((step) => step.done).length,
    total: steps.length,
    steps,
  };
}

export function missionWindow(s: GameState) {
  const modifier = missionModifier(s);
  return Math.max(
    1,
    missionDef(s).window +
      difficultyFor(s.difficulty).missionWindow +
      legacyWindow(s) +
      (modifier?.window ?? 0),
  );
}

export function crisisSol(s: GameState) {
  return s.mission.startSol + Math.max(1, Math.floor(missionWindow(s) / 2));
}

export function missionDeadline(s: GameState) {
  return s.mission.startSol + missionWindow(s);
}

export function missionUnlock(s: GameState): string | undefined {
  const def = missionDef(s);
  if (s.mission.id === 'first-breath') {
    return s.mission.choice === 'cargo'
      ? 'orbital-logistics'
      : s.mission.choice === 'signal'
        ? 'xeno-archive'
        : undefined;
  }
  return typeof def.unlock === 'function' ? def.unlock(s) : def.unlock;
}

export function missionScar(s: GameState): string | undefined {
  return missionDef(s).scar;
}

const THREAT_DEFS: { kind: ThreatState['kind']; defense: number }[] = [
  { kind: 'fauna', defense: 6 },
  { kind: 'storm', defense: 9 },
  { kind: 'signal', defense: 12 },
];

/** One warning per mission, resolved by the defense network on the next sol. */
export function createThreat(s: GameState, id: MissionId = s.mission.id): ThreatState | null {
  if (id === 'first-breath') return null;
  const index = Math.max(0, CAMPAIGN_ORDER.indexOf(id));
  const def = THREAT_DEFS[index % THREAT_DEFS.length];
  return {
    id: `threat-${id}-${s.sol}`,
    kind: def.kind,
    dueSol: s.sol + 1,
    defense: def.defense + Math.min(6, index),
  };
}

export function createMission(
  id: MissionId = 'first-breath',
  startSol = 1,
  seed = 0,
): MissionState {
  return {
    id,
    status: 'active',
    choice: null,
    startSol,
    modifier: modifierFor(id, seed, startSol),
    crisis: null,
    crisisOutcome: null,
    extraction: null,
  };
}

function isMissionId(value: unknown): value is MissionId {
  return value === 'operation' || (typeof value === 'string' && CAMPAIGN_ORDER.includes(value as MissionId));
}

/** Old saves predate the campaign, modifiers, decisions and operations. */
export function normalizeMission(s: GameState): MissionState {
  if (s.mission) {
    const id = isMissionId(s.mission.id) ? s.mission.id : 'first-breath';
    const startSol = s.mission.startSol ?? 1;
    const legacyCrisis = s.mission.crisis as string | null;
    const crisis =
      legacyCrisis === 'gamble'
        ? 'attempt'
        : legacyCrisis === 'secure' || legacyCrisis === 'attempt' || legacyCrisis === 'sacrifice'
          ? legacyCrisis
          : null;
    const crisisOutcome =
      s.mission.crisisOutcome === 'success' || s.mission.crisisOutcome === 'failure'
        ? s.mission.crisisOutcome
        : null;
    return {
      ...s.mission,
      id,
      startSol,
      modifier: s.mission.modifier ?? modifierFor(id, s.seed, startSol),
      crisis,
      crisisOutcome,
      extraction: s.mission.extraction ?? null,
    };
  }

  const first = MISSIONS['first-breath'];
  if (first.steps(s).every((step) => step.test(s))) {
    return {
      ...createMission('first-breath', 1, s.seed),
      status: 'complete',
    };
  }
  if (s.sol >= 1 + first.window) {
    return {
      ...createMission('first-breath', 1, s.seed),
      status: 'failed',
    };
  }
  return createMission('first-breath', 1, s.seed);
}
