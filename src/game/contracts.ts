import { BUILDINGS, CAPS, RESOURCE_MAP, TECHS, countBuilding } from './data';
import type {
  Contract,
  ContractBoard,
  ContractClient,
  ContractKind,
  DailyResult,
  GameState,
  ResourceId,
} from './types';

const STOCK_RESOURCES: ResourceId[] = ['metal', 'crystal', 'biomass', 'water', 'food'];
const CONTRACT_BUILDINGS = ['relay', 'iron_mine', 'lab', 'habitat', 'solar_array', 'cryo_pump'];
const CLIENTS: ContractClient[] = ['orbital', 'guild', 'archive', 'xeno'];

function randomId(kind: ContractKind) {
  return `${kind}-${Math.floor(Math.random() * 1_000_000_000).toString(36)}`;
}

function clientFor(s: GameState, kind: ContractKind, resource?: ResourceId): ContractClient {
  if (s.doctrine === 'xeno' && (kind === 'research' || resource === 'biomass' || resource === 'water')) {
    return 'xeno';
  }
  if (s.doctrine === 'orbital' && (kind === 'build' || kind === 'defense' || resource === 'metal')) {
    return 'orbital';
  }
  return CLIENTS[Math.floor(Math.random() * CLIENTS.length)];
}

function rewardFor(kind: ContractKind, s: GameState) {
  const scale = Math.min(60, s.sol * 4);
  if (kind === 'research') return { research: 30 + scale, biomass: 20 };
  if (kind === 'build') return { metal: 45 + scale, crystal: 20 };
  if (kind === 'population') return { food: 30 + scale, water: 20 };
  if (kind === 'defense') return { metal: 40 + scale, crystal: 15 };
  return { metal: 35 + scale, research: 20 };
}

function makeOffer(s: GameState, forcedKind?: ContractKind): Contract {
  const kind =
    forcedKind ??
    (['stock', 'build', 'population', 'defense', 'research'] as ContractKind[])[
      Math.floor(Math.random() * 5)
    ];

  if (kind === 'build') {
    const building = CONTRACT_BUILDINGS[Math.floor(Math.random() * CONTRACT_BUILDINGS.length)];
    return {
      id: randomId(kind),
      kind,
      building,
      target: countBuilding(s, building) + 2,
      window: 4,
      reward: rewardFor(kind, s),
      client: clientFor(s, kind),
    };
  }

  if (kind === 'population') {
    return {
      id: randomId(kind),
      kind,
      target: Math.max(6, s.population + 2),
      window: 4,
      reward: rewardFor(kind, s),
      client: clientFor(s, kind),
    };
  }

  if (kind === 'defense') {
    return {
      id: randomId(kind),
      kind,
      target: Math.max(10, s.defense + 8),
      window: 3,
      reward: rewardFor(kind, s),
      client: clientFor(s, kind),
    };
  }

  if (kind === 'research') {
    return {
      id: randomId(kind),
      kind,
      target: Math.min(TECHS.length, s.techs.length + 2),
      window: 4,
      reward: rewardFor(kind, s),
      client: clientFor(s, kind),
    };
  }

  const resource = STOCK_RESOURCES[Math.floor(Math.random() * STOCK_RESOURCES.length)];
  return {
    id: randomId(kind),
    kind,
    resource,
    target: Math.min(CAPS[resource], Math.ceil(s.resources[resource] + 40 + s.sol * 5)),
    window: 4,
    reward: rewardFor(kind, s),
    client: clientFor(s, kind, resource),
  };
}

function offerPair(s: GameState): Contract[] {
  const first = makeOffer(s);
  const kinds = (['stock', 'build', 'population', 'defense', 'research'] as ContractKind[]).filter(
    (kind) => kind !== first.kind,
  );
  const second = makeOffer(s, kinds[Math.floor(Math.random() * kinds.length)]);
  return [first, second];
}

export function createContractBoard(s: GameState): ContractBoard {
  return {
    active: null,
    offers: s.daily ? [] : offerPair(s),
    completed: 0,
    failed: 0,
  };
}

export function makeOffers(s: GameState): Contract[] {
  if (s.daily) return [];
  return offerPair(s);
}

export function dailyKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function dailySeed(key = dailyKey()) {
  let hash = 2166136261;
  for (const char of key) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  return (hash >>> 0) % 1_000_000;
}

export function makeDailyContract(s: GameState): Contract {
  const hash = dailySeed(s.daily ?? dailyKey());
  const kind = (['population', 'stock', 'research'] as ContractKind[])[hash % 3];

  if (kind === 'population') {
    return {
      id: `daily-${s.daily}`,
      kind,
      target: 6,
      window: 4,
      reward: { metal: 70, crystal: 30 },
      client: 'daily',
      deadlineSol: s.sol + 4,
      daily: true,
    };
  }

  if (kind === 'research') {
    return {
      id: `daily-${s.daily}`,
      kind,
      target: Math.min(TECHS.length, s.techs.length + 2),
      window: 4,
      reward: { research: 40, biomass: 30 },
      client: 'daily',
      deadlineSol: s.sol + 4,
      daily: true,
    };
  }

  return {
    id: `daily-${s.daily}`,
    kind,
    resource: 'metal',
    target: Math.ceil(s.resources.metal + 120),
    window: 4,
    reward: { crystal: 40, research: 30 },
    client: 'daily',
    deadlineSol: s.sol + 4,
    daily: true,
  };
}

export function contractMetric(s: GameState, contract: Contract) {
  switch (contract.kind) {
    case 'stock':
      return s.resources[contract.resource ?? 'metal'];
    case 'build':
      return countBuilding(s, contract.building ?? 'relay');
    case 'population':
      return s.population;
    case 'defense':
      return s.defense;
    case 'research':
      return s.techs.length;
  }
}

export function contractDone(s: GameState, contract: Contract) {
  return contractMetric(s, contract) >= contract.target;
}

export function contractClientKey(contract: Contract) {
  return `contract.client.${contract.client}`;
}

export function contractObjective(
  contract: Contract,
  t: (key: string, params?: Record<string, string | number>) => string,
  tr: (text: string) => string,
) {
  switch (contract.kind) {
    case 'stock':
      return t('contract.kind.stock', {
        n: contract.target,
        resource: tr(RESOURCE_MAP[contract.resource ?? 'metal'].label),
      });
    case 'build':
      return t('contract.kind.build', {
        n: contract.target,
        building: tr(BUILDINGS[contract.building ?? 'relay']?.name ?? contract.building ?? ''),
      });
    case 'population':
      return t('contract.kind.population', { n: contract.target });
    case 'defense':
      return t('contract.kind.defense', { n: contract.target });
    case 'research':
      return t('contract.kind.research', { n: contract.target });
  }
}

const DAILY_RECORD_KEY = 'aetherfall.daily';

export interface DailyRecord {
  date: string;
  result: DailyResult;
  sol: number;
}

export function readDailyRecord(): DailyRecord | null {
  try {
    const raw = localStorage.getItem(DAILY_RECORD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailyRecord;
    return parsed?.date ? parsed : null;
  } catch {
    return null;
  }
}

export function writeDailyRecord(record: DailyRecord) {
  try {
    localStorage.setItem(DAILY_RECORD_KEY, JSON.stringify(record));
  } catch {
    /* storage unavailable — the run still counts */
  }
}
