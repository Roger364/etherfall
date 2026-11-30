export type Status = 'intro' | 'playing' | 'won' | 'lost';

export type ResourceId = 'metal' | 'crystal' | 'biomass' | 'water' | 'food' | 'research';

export type TerrainId = 'ash' | 'xenoflore' | 'crystal' | 'ice' | 'iron' | 'rift' | 'ruins';

export type Category = 'extraction' | 'energie' | 'vie' | 'science' | 'defense' | 'protocole';

export type LogKind = 'info' | 'good' | 'bad' | 'build' | 'event';

export type MissionStatus = 'active' | 'choice' | 'crisis' | 'extract' | 'complete' | 'failed';
export type MissionChoice = 'cargo' | 'signal';
export type MissionCrisisChoice = 'secure' | 'attempt' | 'sacrifice';
export type MissionCrisisOutcome = 'success' | 'failure';
export type MissionExtractionChoice = 'leave' | 'stay';
export type MissionId =
  | 'first-breath'
  | 'glass-flesh'
  | 'firefly-ball'
  | 'crystal-heist'
  | 'root-cathedral'
  | 'machine-choir'
  | 'last-dawn'
  | 'operation';
export type Doctrine = 'orbital' | 'xeno';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type ThreatKind = 'fauna' | 'storm' | 'signal';
export type EndingId = 'escape' | 'colony';
export type StoryChainId = 'sky' | 'memory' | 'crew';

export interface ThreatState {
  id: string;
  kind: ThreatKind;
  /** Sol on which the threat resolves. */
  dueSol: number;
  /** Minimum defense needed to repel it. */
  defense: number;
}

export interface MissionState {
  id: MissionId;
  status: MissionStatus;
  choice: MissionChoice | null;
  /** Sol on which this chapter started; old saves default to 1. */
  startSol: number;
  /** Operation modifier chosen when the mission starts. */
  modifier: string | null;
  crisis: MissionCrisisChoice | null;
  crisisOutcome: MissionCrisisOutcome | null;
  extraction: MissionExtractionChoice | null;
}

export type CrewRole = 'engineer' | 'botanist' | 'medic' | 'xenologist';

export interface CrewMember {
  id: CrewRole;
  name: string;
  alive: boolean;
}

export type ContractKind = 'stock' | 'build' | 'population' | 'defense' | 'research';
export type ContractClient = 'orbital' | 'guild' | 'archive' | 'xeno' | 'daily';

export interface Contract {
  id: string;
  kind: ContractKind;
  target: number;
  /** Number of sols allowed once accepted. */
  window: number;
  reward: Partial<Record<ResourceId, number>>;
  client: ContractClient;
  resource?: ResourceId;
  building?: string;
  /** Set when the contract is accepted. */
  deadlineSol?: number;
  daily?: boolean;
}

export interface ContractBoard {
  active: Contract | null;
  offers: Contract[];
  completed: number;
  failed: number;
}

export type DailyResult = 'success' | 'failed';

export interface Tile {
  q: number;
  r: number;
  key: string;
  terrain: TerrainId;
  richness: number;
  building: string | null;
  /** Building level 1-3. Missing on old saves means level 1. */
  level?: number;
  /** A one-use narrative site generated with the map. */
  landmark?: string;
  landmarkUsed?: boolean;
  /** French outcome text from the chosen site interaction. */
  landmarkNote?: string;
}

export interface BuildingDef {
  id: string;
  name: string;
  category: Category;
  desc: string;
  cost: Partial<Record<ResourceId, number>>;
  /** positive = produces power, negative = consumes */
  power: number;
  jobs: number;
  terrain?: TerrainId[];
  requiresTech?: string;
  /** Exclusive module unlocked by the colony doctrine. */
  requiresDoctrine?: Doctrine;
  output?: { resource: ResourceId; rate: number }[];
  input?: { resource: ResourceId; rate: number };
  popCap?: number;
  morale?: number;
  defense?: number;
  unique?: boolean;
  buildable?: boolean;
  /** Defaults to true; relay/core/beacon are not worth upgrading. */
  upgradable?: boolean;
}

export interface TerrainDef {
  id: TerrainId;
  name: string;
  short: string;
  resource?: ResourceId;
  color: string;
  edge: string;
  glow: string;
  desc: string;
}

export interface TechDef {
  id: string;
  name: string;
  branch: string;
  cost: number;
  desc: string;
  requires?: string[];
}

export interface ObjectiveDef {
  id: string;
  title: string;
  hint: string;
  reward?: Partial<Record<ResourceId, number>>;
  test: (s: GameState) => boolean;
}

export interface LogEntry {
  id: number;
  sol: number;
  text: string;
  kind: LogKind;
}

export interface Toast {
  id: number;
  text: string;
  kind: 'good' | 'bad' | 'info';
}

export interface Modifier {
  id: string;
  label: string;
  cycles: number;
  effect: { solar?: number; research?: number; morale?: number; extract?: number; power?: number };
}

export interface GameState {
  version: number;
  seed: number;
  /** Cursor of the run's deterministic PRNG. */
  rng: number;
  /** Next id for logs and toasts; kept in state so the reducer stays pure. */
  idSeq: number;
  /** Unique id for this expedition, used to make archive bookkeeping idempotent. */
  runId: string;
  status: Status;
  tiles: Record<string, Tile>;
  resources: Record<ResourceId, number>;
  deltas: Record<ResourceId, number>;
  population: number;
  popCap: number;
  morale: number;
  moraleTarget: number;
  hunger: number;
  growth: number;
  sol: number;
  cycle: number;
  speed: number;
  techs: string[];
  objectives: string[];
  log: LogEntry[];
  toasts: Toast[];
  event: { id: string } | null;
  eventHistory: string[];
  mission: MissionState;
  doctrine: Doctrine | null;
  difficulty: Difficulty;
  unlocks: string[];
  scars: string[];
  crew: CrewMember[];
  contracts: ContractBoard;
  daily: string | null;
  dailyResult: DailyResult | null;
  nextEventIn: number;
  /** Remaining cooldown in cycles for each crew order. */
  crewOrders: Record<CrewRole, number>;
  /** A telegraphed danger with one sol to prepare. */
  threat: ThreatState | null;
  modifiers: Modifier[];
  beaconProgress: number;
  stats: { built: number; events: number; cycles: number; demolitions: number };
  selection: string | null;
  buildMode: string | null;
  power: { produced: number; demand: number; load: number };
  jobs: { total: number; filled: number };
  defense: number;
  eff: Record<string, number>;
  offline: number;
  /** Narrative flags set by chain choices; they gate later beats. */
  storyFlags: string[];
  /** Last chain event resolved, used for ARIA's comment. */
  lastStory: string | null;
  /** Non-null while the player chooses how the expedition ends. */
  finale: 'choice' | null;
  ending: EndingId | null;
  /** Snapshot of the state just before the last place/upgrade/demolish, cleared on tick. */
  lastUndo?: GameState | null;
}

export type Action =
  | { type: 'start'; seed: number; daily?: string; difficulty?: Difficulty }
  | { type: 'tick' }
  | { type: 'speed'; value: number }
  | { type: 'select'; key: string | null }
  | { type: 'build-mode'; id: string | null }
  | { type: 'place'; key: string }
  | { type: 'demolish'; key: string }
  | { type: 'upgrade'; key: string }
  | { type: 'research'; id: string }
  | { type: 'event-choice'; index: number }
  | { type: 'site'; key: string; choice: number }
  | { type: 'mission-choice'; choice: MissionChoice }
  | { type: 'mission-crisis'; choice: MissionCrisisChoice }
  | { type: 'mission-extract'; choice: MissionExtractionChoice }
  | { type: 'mission-start'; id: MissionId }
  | { type: 'mission-operation' }
  | { type: 'contract-accept'; id: string }
  | { type: 'contract-abandon' }
  | { type: 'crew-order'; role: CrewRole }
  | { type: 'finale'; choice: EndingId }
  | { type: 'dismiss-toast'; id: number }
  | { type: 'undo' }
  | { type: 'restart' }
  | { type: 'menu' };
