import {
  BUILDINGS,
  CAPS,
  CYCLES_PER_SOL,
  MAX_LEVEL,
  OBJECTIVES,
  RESOURCES,
  SPEEDS,
  TECH_MAP,
  TERRAIN,
  isDay,
  levelOf,
  levelScale,
  upgradeCost,
} from './data';
import { DIRS, tileKey } from './hex';
import { placementIssue } from './placement';
import { randomInt } from './rng';
import { generateMap } from './map';
import { EVENTS, pickEvent } from './events';
import { LANDMARKS } from './landmarks';
import { difficultyFor, normalizeDifficulty } from './difficulty';
import {
  SCARS,
  UNLOCKS,
  addScar,
  addUnlock,
  legacyLifeSupportMultiplier,
  legacyOutputMultiplier,
  legacyStartMorale,
} from './legacy';
import { t, tr } from './i18n';
import { recordArchiveEvent, recordArchiveLost, recordArchiveRun, recordArchiveXeno } from './archive';
import { runScore } from './score';
import {
  createMission,
  createThreat,
  crisisSol,
  isCampaignFinal,
  missionDeadline,
  missionDef,
  missionModifier,
  missionProgress,
  missionScar,
  missionUnlock,
  nextMissionId,
  normalizeMission,
  campaignComplete,
} from './mission';
import {
  createCrew,
  createCrewOrders,
  hasCrew,
  normalizeCrew,
  normalizeCrewOrders,
  syncCrew,
} from './crew';
import {
  contractClientKey,
  contractDone,
  createContractBoard,
  makeDailyContract,
  makeOffers,
  writeDailyRecord,
} from './contracts';
import type {
  Action,
  Contract,
  CrewRole,
  Difficulty,
  GameState,
  LogKind,
  EndingId,
  MissionChoice,
  MissionCrisisChoice,
  MissionExtractionChoice,
  MissionId,
  ResourceId,
  Tile,
} from './types';

export const SAVE_KEY = 'aetherfall.save.v3';
export const VERSION = 3;

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const finiteOr = (value: unknown, fallback: number): number =>
  isFiniteNumber(value) ? value : fallback;

const blank = (): Record<ResourceId, number> => ({
  metal: 0,
  crystal: 0,
  biomass: 0,
  water: 0,
  food: 0,
  research: 0,
});

function log(s: GameState, text: string, kind: LogKind = 'info') {
  s.log.push({ id: s.idSeq++, sol: s.sol, text, kind });
  if (s.log.length > 90) s.log = s.log.slice(-90);
}

function toast(s: GameState, text: string, kind: 'good' | 'bad' | 'info' = 'info') {
  s.toasts.push({ id: s.idSeq++, text, kind });
  if (s.toasts.length > 4) s.toasts = s.toasts.slice(-4);
}

const hasTech = (s: GameState, id: string) => s.techs.includes(id);

const mod = (s: GameState, key: 'solar' | 'research' | 'extract' | 'morale' | 'power') =>
  s.modifiers.reduce((acc, m) => acc * (m.effect[key] ?? 1), 1);

function neighbourCount(s: GameState, t: Tile) {
  let n = 0;
  for (const [dq, dr] of DIRS) {
    const nt = s.tiles[tileKey(t.q + dq, t.r + dr)];
    if (nt?.building) n++;
  }
  return n;
}

export function createIntro(): GameState {
  return {
    version: VERSION,
    seed: 0,
    rng: 1,
    idSeq: 1,
    runId: 'intro',
    status: 'intro',
    tiles: {},
    resources: blank(),
    deltas: blank(),
    population: 0,
    popCap: 0,
    morale: 60,
    moraleTarget: 60,
    hunger: 0,
    growth: 0,
    sol: 1,
    cycle: 0,
    speed: 1,
    techs: [],
    objectives: [],
    log: [],
    toasts: [],
    event: null,
    eventHistory: [],
    mission: createMission('first-breath', 1, 0),
    doctrine: null,
    difficulty: 'normal',
    unlocks: [],
    scars: [],
    crew: createCrew(0),
    contracts: { active: null, offers: [], completed: 0, failed: 0 },
    daily: null,
    dailyResult: null,
    nextEventIn: 44,
    crewOrders: createCrewOrders(),
    threat: null,
    modifiers: [],
    beaconProgress: 0,
    storyFlags: [],
    lastStory: null,
    finale: null,
    ending: null,
    stats: { built: 0, events: 0, cycles: 0, demolitions: 0 },
    selection: null,
    buildMode: null,
    power: { produced: 0, demand: 0, load: 0 },
    jobs: { total: 0, filled: 0 },
    defense: 0,
    eff: {},
    offline: 0,
    lastUndo: null,
  };
}

export function startGame(
  seed: number,
  daily: string | null = null,
  difficulty: Difficulty = 'normal',
): GameState {
  // Every run starts its own counters, including log/toast ids.
  const settings = difficultyFor(difficulty);
  const tiles = generateMap(seed);
  const core = tileKey(0, 0);
  tiles[core] = { ...tiles[core], terrain: 'ash', richness: 0, building: 'core' };
  const s: GameState = {
    ...createIntro(),
    seed,
    rng: seed >>> 0,
    idSeq: 1,
    runId: `${seed}-${daily ?? 'run'}-1`,
    status: 'playing',
    mission: createMission('first-breath', 1, seed),
    tiles,
    resources: {
      metal: Math.round(110 * settings.startingResources),
      crystal: Math.round(30 * settings.startingResources),
      biomass: Math.round(45 * settings.startingResources),
      water: Math.round(42 * settings.startingResources),
      food: Math.round(60 * settings.startingResources),
      research: 0,
    },
    population: 4,
    morale: clamp(64 + settings.startMorale, 0, 100),
    sol: 1,
    cycle: 0,
    speed: 1,
    // The first chapter gets one scripted contact before its deadline: the
    // player should meet a decision, not only a checklist. It must also land
    // before the first mission can complete (dawn is at sol 2, cycle 12).
    // Later events use the regular 36-60 cycle cadence.
    nextEventIn: Math.max(8, Math.round(9 * settings.eventInterval)),
    daily,
    difficulty,
    crew: createCrew(4),
  };
  s.contracts = createContractBoard(s);
  if (daily) {
    s.contracts.active = makeDailyContract(s);
    s.contracts.offers = [];
  }
  log(s, t('log.arrival'), 'info');
  log(s, t('log.firstDirective'), 'info');
  log(s, t(missionDef(s).startLogKey), 'event');
  recompute(s);
  return s;
}

function networkKeys(s: GameState): Set<string> {
  const connected = new Set<string>();
  const core = Object.values(s.tiles).find((t) => t.building === 'core');
  if (!core) return connected;

  const stack = [core.key];
  connected.add(core.key);
  while (stack.length) {
    const k = stack.pop() as string;
    const t = s.tiles[k];
    if (!t) continue;
    for (const [dq, dr] of DIRS) {
      const nk = tileKey(t.q + dq, t.r + dr);
      if (!connected.has(nk) && s.tiles[nk]?.building) {
        connected.add(nk);
        stack.push(nk);
      }
    }
  }
  return connected;
}

export function recompute(s: GameState) {
  const built = Object.values(s.tiles).filter((t) => t.building);
  const connected = networkKeys(s);

  const solarMul = (hasTech(s, 'thermal') ? 1.6 : 1) * mod(s, 'solar');

  let jobsTotal = 0;
  for (const t of built) {
    if (connected.has(t.key)) jobsTotal += BUILDINGS[t.building as string].jobs;
  }
  const staffRatio = jobsTotal > 0 ? Math.min(1, s.population / jobsTotal) : 1;

  let produced = 0;
  let demand = 0;
  for (const t of built) {
    if (!connected.has(t.key)) continue;
    const def = BUILDINGS[t.building as string];
    const work = def.jobs > 0 ? 0.35 + 0.65 * staffRatio : 1;
    const syn = 1 + Math.min(0.4, 0.08 * neighbourCount(s, t));
    if (def.power > 0) {
      let p = def.power * levelScale(levelOf(t));
      if (def.id === 'solar_array') p *= (isDay(s) ? 1 : 0.14) * solarMul;
      if (def.id === 'fusion_reactor' && s.resources.crystal < 0.15) p = 0;
      produced += p * work * syn;
    } else {
      demand += -def.power;
    }
  }

  produced *= (hasCrew(s, 'engineer') ? 1.12 : 1) * mod(s, 'power');
  const load = demand <= 0 ? 1 : Math.min(1, produced / demand);

  s.eff = {};
  for (const t of built) {
    const def = BUILDINGS[t.building as string];
    const work = def.jobs > 0 ? 0.35 + 0.65 * staffRatio : 1;
    const syn = 1 + Math.min(0.4, 0.08 * neighbourCount(s, t));
    if (!connected.has(t.key)) {
      s.eff[t.key] = 0;
      continue;
    }
    const powerFactor = def.power > 0 ? 1 : load;
    s.eff[t.key] = powerFactor * work * syn;
  }

  let cap = 0;
  for (const t of built) {
    if (!connected.has(t.key)) continue;
    const def = BUILDINGS[t.building as string];
    cap += (def.popCap ?? 0) * levelScale(levelOf(t));
  }
  if (hasTech(s, 'habitat-2')) cap += 4;
  if (hasTech(s, 'terraform')) cap += 4;
  s.popCap = Math.round(cap);

  const defense = built
    .filter(
      (t) =>
        connected.has(t.key) &&
        (BUILDINGS[t.building as string].defense ?? 0) > 0 &&
        (s.eff[t.key] ?? 0) > 0.05,
    )
    .reduce(
      (acc, t) =>
        acc +
        (BUILDINGS[t.building as string].defense ?? 0) * levelScale(levelOf(t)),
      0,
    );
  s.defense = Math.round(defense * (hasTech(s, 'shielding') ? 1.3 : 1));

  s.jobs = { total: jobsTotal, filled: Math.min(s.population, jobsTotal) };
  s.power = {
    produced: Math.round(produced * 10) / 10,
    demand: Math.round(demand * 10) / 10,
    load,
  };
  s.offline = built.filter((t) => !connected.has(t.key) || (s.eff[t.key] ?? 0) <= 0.02).length;

  let target = 58;
  let moraleBonus = 0;
  for (const t of built) {
    if (!connected.has(t.key) || (s.eff[t.key] ?? 0) <= 0.05) continue;
    const bonus = BUILDINGS[t.building as string].morale ?? 0;
    if (bonus > 0) moraleBonus += bonus * levelScale(levelOf(t));
  }
  target += Math.round(moraleBonus);
  if (hasTech(s, 'terraform')) target += 3;
  if (s.resources.food > s.population * 4) target += 4;
  if (s.resources.water > s.population * 3) target += 2;
  if (s.population > s.popCap) target -= 22;
  if (s.offline > 0) target -= Math.min(18, s.offline * 5);
  if (s.hunger > 0) target -= 30;
  if (hasCrew(s, 'medic')) target += 6;
  target += mod(s, 'morale') - 1;
  s.moraleTarget = clamp(target, 0, 100);
}

export interface NetworkPreview {
  connected: boolean;
  neighbors: number;
  synergy: number;
  efficiency: number;
}

/** Read the network and adjacency of an existing tile for the inspector. */
export function networkInfo(s: GameState, key: string): NetworkPreview {
  const tile = s.tiles[key];
  const neighbors = tile ? neighbourCount(s, tile) : 0;
  return {
    connected: networkKeys(s).has(key),
    neighbors,
    synergy: Math.min(0.4, neighbors * 0.08),
    efficiency: s.eff[key] ?? 0,
  };
}

/** Estimate a building before committing: connection, adjacency and efficiency. */
export function previewPlacement(
  s: GameState,
  id: string,
  key: string,
): NetworkPreview | null {
  const tile = s.tiles[key];
  const def = BUILDINGS[id];
  if (!tile || tile.building || !def) return null;

  const probe: GameState = {
    ...s,
    tiles: { ...s.tiles, [key]: { ...tile, building: id, level: 1 } },
  };
  recompute(probe);
  const nextTile = probe.tiles[key];
  const neighbors = nextTile ? neighbourCount(probe, nextTile) : 0;
  return {
    connected: networkKeys(probe).has(key),
    neighbors,
    synergy: Math.min(0.4, neighbors * 0.08),
    efficiency: probe.eff[key] ?? 0,
  };
}

function draftState(s: GameState): GameState {
  return {
    ...s,
    resources: { ...s.resources },
    deltas: { ...s.deltas },
    log: [...s.log],
    toasts: [...s.toasts],
    techs: [...s.techs],
    objectives: [...s.objectives],
    stats: { ...s.stats },
    modifiers: s.modifiers.map((m) => ({ ...m })),
    crewOrders: { ...s.crewOrders },
    threat: s.threat ? { ...s.threat } : null,
    eventHistory: [...s.eventHistory],
    storyFlags: [...s.storyFlags],
    mission: { ...s.mission },
    // Keep the undo available across passive ticks. It is cleared at every
    // world event or mission decision, where rewinding would rewrite a result.
    lastUndo: s.lastUndo ?? null,
    unlocks: [...s.unlocks],
    scars: [...s.scars],
    crew: s.crew.map((member) => ({ ...member })),
    contracts: {
      active: s.contracts.active ? { ...s.contracts.active } : null,
      offers: s.contracts.offers.map((contract) => ({ ...contract })),
      completed: s.contracts.completed,
      failed: s.contracts.failed,
    },
  };
}

function clampResources(r: Record<ResourceId, number>) {
  for (const res of RESOURCES) r[res.id] = clamp(r[res.id], 0, CAPS[res.id]);
}

export function grantResources(
  s: GameState,
  reward: Partial<Record<ResourceId, number>>,
): void {
  const known = new Set<ResourceId>(RESOURCES.map((res) => res.id));
  for (const [key, value] of Object.entries(reward)) {
    const id = key as ResourceId;
    if (!known.has(id)) continue;
    const delta = typeof value === 'number' && Number.isFinite(value) ? value : 0;
    s.resources[id] += delta;
  }
  clampResources(s.resources);
}

function checkObjectives(s: GameState) {
  for (const o of OBJECTIVES) {
    if (s.objectives.includes(o.id)) continue;
    if (!o.test(s)) continue;
    s.objectives.push(o.id);
    if (o.reward) grantResources(s, o.reward);
    log(s, t('log.objective', { title: tr(o.title) }), 'good');
    toast(s, t('toast.objective', { title: tr(o.title) }), 'good');
  }
  checkMission(s);
  checkContracts(s);
}

function markCrewLoss(s: GameState, lost: ReturnType<typeof syncCrew>) {
  if (lost.length) recordArchiveLost(lost.map((member) => member.name));
  for (const member of lost) {
    log(
      s,
      t('crew.lostLog', { name: member.name, role: t(`crew.${member.id}.role`) }),
      'bad',
    );
    toast(s, t('crew.lostToast', { name: member.name }), 'bad');
  }
}

function grantMissionReward(s: GameState, def: ReturnType<typeof missionDef>) {
  const reward = def.reward?.(s);
  if (reward) grantResources(s, reward);
}

function grantMissionUnlock(s: GameState) {
  const id = missionUnlock(s);
  if (!id) return;
  if (addUnlock(s, id)) {
    const name = t(UNLOCKS[id]?.nameKey ?? 'mission.unlockTitle');
    log(s, t('mission.unlockLog', { name }), 'good');
    toast(s, t('mission.unlockToast', { name }), 'good');
  }
}

function finishMission(s: GameState, def: ReturnType<typeof missionDef>) {
  s.lastUndo = null;
  s.mission = { ...s.mission, status: 'complete' };
  grantMissionReward(s, def);
  grantMissionUnlock(s);
  log(s, t(def.completeLogKey), 'good');
  toast(s, t(def.completeToastKey), 'good');
}

function checkMission(s: GameState) {
  if (s.status !== 'playing' || s.event || s.mission.status !== 'active') return;
  const def = missionDef(s);

  const { done, total } = missionProgress(s);

  // A crisis interrupts the objective race before the mission can settle.
  // If the player finishes early, the crisis still lands before extraction.
  if (
    def.crisis &&
    !s.mission.crisis &&
    s.sol < missionDeadline(s) &&
    (s.sol >= crisisSol(s) || done === total)
  ) {
    s.lastUndo = null;
    s.mission = { ...s.mission, status: 'crisis' };
    log(s, t(def.crisis.titleKey), 'event');
    toast(s, t(def.crisis.titleKey), 'info');
    return;
  }
  if (done === total) {
    if (def.hasChoice) {
      s.lastUndo = null;
      s.mission = { ...s.mission, status: 'choice', choice: null };
      log(s, t(def.completeLogKey), 'good');
      toast(s, t(def.completeToastKey), 'good');
    } else if (def.extraction && s.sol < missionDeadline(s) && !s.mission.extraction) {
      s.lastUndo = null;
      s.mission = { ...s.mission, status: 'extract' };
      log(s, t('mission.extraction.readyLog'), 'info');
      toast(s, t('mission.extraction.readyToast'), 'good');
    } else {
      finishMission(s, def);
    }
  } else if (s.sol >= missionDeadline(s)) {
    s.lastUndo = null;
    s.mission = { ...s.mission, status: 'failed' };
    log(s, t(def.failLogKey), 'bad');
    toast(s, t(def.failToastKey), 'bad');
    const scar = missionScar(s);
    if (scar && addScar(s, scar)) {
      const name = t(SCARS[scar]?.nameKey ?? 'mission.scarTitle');
      log(s, t('mission.scarLog', { name }), 'bad');
      toast(s, t('mission.scarToast', { name }), 'bad');
    }
  }
}

function completeDaily(s: GameState, result: 'success' | 'failed') {
  if (!s.daily) return;
  s.dailyResult = result;
  writeDailyRecord({ date: s.daily, result, sol: s.sol });
  toast(
    s,
    t(result === 'success' ? 'daily.successToast' : 'daily.failToast'),
    result === 'success' ? 'good' : 'bad',
  );
}

function checkContracts(s: GameState) {
  const active = s.contracts.active;
  if (!active) return;
  const client = t(contractClientKey(active));

  if (contractDone(s, active)) {
    grantResources(s, active.reward);
    s.contracts.completed += 1;
    s.contracts.active = null;
    s.contracts.offers = makeOffers(s);
    clampResources(s.resources);
    log(s, t('contract.completeLog', { client }), 'good');
    toast(s, t('contract.completeToast', { client }), 'good');
    if (active.daily) completeDaily(s, 'success');
    return;
  }

  if (active.deadlineSol !== undefined && s.sol >= active.deadlineSol) {
    s.contracts.failed += 1;
    s.contracts.active = null;
    s.contracts.offers = makeOffers(s);
    log(s, t('contract.failLog', { client }), 'bad');
    toast(s, t('contract.failToast', { client }), 'bad');
    if (active.daily) completeDaily(s, 'failed');
  }
}

function beaconReady(s: GameState): boolean {
  const beacon = Object.values(s.tiles).find((tile) => tile.building === 'beacon');
  return Boolean(
    beacon && networkKeys(s).has(beacon.key) && (s.eff[beacon.key] ?? 0) >= 0.5,
  );
}

function endCheck(s: GameState) {
  if (s.status !== 'playing') return;
  if (s.population <= 0) {
    s.lastUndo = null;
    s.status = 'lost';
    log(s, t('log.lost'), 'bad');
    recordArchiveRun(null, runScore(s), s.runId);
  } else if (!s.finale && s.beaconProgress >= 6 && beaconReady(s)) {
    s.lastUndo = null;
    s.speed = 0;
    s.finale = 'choice';
    log(s, t('finale.readyLog'), 'event');
    toast(s, t('finale.readyToast'), 'good');
  }
}

function tick(prev: GameState): GameState {
  if (prev.status !== 'playing' || prev.event) return prev;
  const s = draftState(prev);
  const settings = difficultyFor(s.difficulty);
  const missionSettings = missionModifier(s);
  const before: Record<ResourceId, number> = { ...s.resources };
  s.stats.cycles += 1;

  s.modifiers = s.modifiers.map((m) => ({ ...m, cycles: m.cycles - 1 })).filter((m) => m.cycles > 0);
  for (const role of Object.keys(s.crewOrders) as CrewRole[]) {
    s.crewOrders[role] = Math.max(0, s.crewOrders[role] - 1);
  }

  s.cycle += 1;
  if (s.cycle >= CYCLES_PER_SOL) {
    s.cycle = 0;
    s.sol += 1;
    if (s.sol % 3 === 0) log(s, t('log.sol', { sol: s.sol }), 'info');
  }

  recompute(s);

  // ---- production & inputs
  for (const tile of Object.values(s.tiles)) {
    if (!tile.building) continue;
    const def = BUILDINGS[tile.building];
    let e = s.eff[tile.key] ?? 0;
    if (e <= 0.001) continue;

    if (def.input) {
      const need = def.input.rate * e;
      const have = s.resources[def.input.resource];
      const used = Math.min(need, have);
      s.resources[def.input.resource] = have - used;
      e = need > 0 ? e * (used / need) : 0;
    }
    if (e <= 0.001) continue;

    const rich = def.terrain ? 1 + Math.max(0, tile.richness - 1) * 0.35 : 1;
    const level = levelScale(levelOf(tile));
    for (const out of def.output ?? []) {
      let mult = mod(s, 'extract');
      if (out.resource === 'research') {
        mult *= hasTech(s, 'neural') ? 1.5 : 1;
        mult *= hasTech(s, 'quantum-lab') ? 1.25 : 1;
      }
      if (out.resource === 'metal' || out.resource === 'crystal') mult *= hasTech(s, 'deep-drill') ? 1.4 : 1;
      if (out.resource === 'biomass') mult *= hasTech(s, 'xeno-bio') ? 1.4 : 1;
      if (out.resource === 'water') mult *= hasTech(s, 'water-loop') ? 1.25 : 1;
      if (out.resource === 'food') mult *= hasTech(s, 'bioreactor') ? 1.25 : 1;
      if (s.doctrine === 'orbital' && (out.resource === 'metal' || out.resource === 'crystal')) {
        mult *= 1.08;
      }
      if (s.doctrine === 'xeno' && (out.resource === 'research' || out.resource === 'biomass')) {
        mult *= 1.08;
      }
      if ((out.resource === 'biomass' || out.resource === 'food') && hasCrew(s, 'botanist')) {
        mult *= 1.15;
      }
      if (out.resource === 'research' && hasCrew(s, 'xenologist')) mult *= 1.15;
      s.resources[out.resource] +=
        out.rate *
        e *
        rich *
        mult *
        level *
        settings.output *
        (missionSettings?.output ?? 1) *
        legacyOutputMultiplier(s, out.resource);
    }
    if (tile.building === 'beacon' && e >= 0.5) {
      s.beaconProgress = Math.min(6, s.beaconProgress + 1);
      if (s.beaconProgress === 1) toast(s, t('log.beaconFirst'), 'good');
    }
  }
  clampResources(s.resources);

  // ---- life support
  const pop = s.population;
  const foodNeed =
    pop *
    0.18 *
    settings.lifeSupport *
    (missionSettings?.lifeSupport ?? 1) *
    legacyLifeSupportMultiplier(s);
  const waterNeed =
    pop *
    0.14 *
    settings.lifeSupport *
    (missionSettings?.lifeSupport ?? 1) *
    legacyLifeSupportMultiplier(s);
  const foodOk = s.resources.food >= foodNeed;
  const waterOk = s.resources.water >= waterNeed;
  s.resources.food = Math.max(0, s.resources.food - foodNeed);
  s.resources.water = Math.max(0, s.resources.water - waterNeed);

  if (!foodOk || !waterOk) {
    if (s.hunger === 0) {
      log(s, !foodOk ? t('log.noFood') : t('log.noWater'), 'bad');
      toast(s, !foodOk ? t('toast.famine') : t('toast.noWater'), 'bad');
    }
    s.hunger += 1;
    if (s.hunger >= 3) {
      s.hunger = 0;
      s.population = Math.max(0, s.population - 1);
      s.morale = Math.max(0, s.morale - 8);
      log(s, t('log.starvation'), 'bad');
      toast(s, t('toast.minusColon'), 'bad');
      markCrewLoss(s, syncCrew(s));
    }
  } else {
    s.hunger = Math.max(0, s.hunger - 1);
  }

  // ---- growth
  if (
    foodOk &&
    waterOk &&
    s.resources.food > 2 &&
    s.resources.water > 1 &&
    s.population < s.popCap &&
    s.morale > 38
  ) {
    s.growth += 0.16 + 0.08 * (s.morale / 100);
    if (s.growth >= 1) {
      s.growth -= 1;
      s.population += 1;
      log(s, t('log.newColon', { n: s.population }), 'good');
      toast(s, t('toast.plusColon', { n: s.population }), 'good');
      s.morale += 2;
    }
  } else {
    s.growth = Math.max(0, s.growth - 0.05);
  }

  // ---- morale
  s.morale = clamp(s.morale + (s.moraleTarget - s.morale) * 0.09, 0, 100);

  // ---- events
  s.nextEventIn -= 1;
  const firstContact = s.stats.events === 0 && s.mission.id === 'first-breath';
  if (s.nextEventIn <= 0 && (s.stats.cycles > 16 || firstContact)) {
    const ev = firstContact
      ? EVENTS.find((entry) => entry.id === 'first-contact') ??
        pickEvent(s)
      : pickEvent(s);
    s.lastUndo = null;
    s.event = { id: ev.id };
    recordArchiveEvent(ev.id);
    s.nextEventIn = Math.round(
      (36 + randomInt(s, 24)) *
        settings.eventInterval *
        (missionSettings?.eventInterval ?? 1),
    );
    s.eventHistory.push(ev.id);
    if (s.eventHistory.length > 10) s.eventHistory = s.eventHistory.slice(-10);
    log(s, t('log.event', { title: tr(ev.title) }), 'event');
  }

  // ---- telegraphed threat
  const threat = s.threat;
  if (threat && s.sol >= threat.dueSol) {
    const name = t(`threat.${threat.kind}`);
    if (s.defense >= threat.defense) {
      const reward =
        threat.kind === 'fauna' ? 'biomass' : threat.kind === 'storm' ? 'crystal' : 'research';
      grantResources(s, { [reward]: 30 });
      log(s, t('threat.repelledLog', { name }), 'good');
      toast(s, t('threat.repelledToast', { name }), 'good');
    } else {
      s.morale = clamp(s.morale - 10, 0, 100);
      s.population = Math.max(1, s.population - 1);
      markCrewLoss(s, syncCrew(s));
      log(s, t('threat.hitLog', { name }), 'bad');
      toast(s, t('threat.hitToast', { name }), 'bad');
    }
    s.threat = null;
  }

  // ---- directives
  checkObjectives(s);

  clampResources(s.resources);
  for (const res of RESOURCES) s.deltas[res.id] = s.resources[res.id] - before[res.id];

  endCheck(s);
  return s;
}

function canPay(res: Record<ResourceId, number>, cost: Partial<Record<ResourceId, number>>) {
  return Object.entries(cost).every(([k, v]) => res[k as ResourceId] >= (v ?? 0));
}

function payCost(res: Record<ResourceId, number>, cost: Partial<Record<ResourceId, number>>) {
  for (const [k, v] of Object.entries(cost)) res[k as ResourceId] -= v ?? 0;
}

function place(s0: GameState, key: string): GameState {
  const mode = s0.buildMode;
  if (!mode) return s0;
  const def = BUILDINGS[mode];
  const tile = s0.tiles[key];
  const s = draftState(s0);
  if (!def || !tile) return s0;

  const issue = placementIssue(s, mode, key);
  if (issue) {
    if (issue === 'unknown') return s0;
    let message: string;
    switch (issue) {
      case 'occupied':
        message = t('toast.occupied');
        break;
      case 'rift':
        message = t('toast.rift');
        break;
      case 'landmark':
        message = t('toast.landmark');
        break;
      case 'terrain':
        message = t('toast.terrain', {
          list: (def.terrain ?? []).map((id) => tr(TERRAIN[id].name)).join(' / '),
        });
        break;
      case 'tech':
        message = t('toast.techReq');
        break;
      case 'doctrine':
        message = t('toast.doctrineReq');
        break;
      case 'unique':
        message = t('toast.unique');
        break;
      case 'poor':
        message = t('toast.poor');
        break;
    }
    toast(s, message, 'bad');
    return s;
  }

  const undo = { ...s0, lastUndo: null };
  payCost(s.resources, def.cost);
  s.tiles = { ...s.tiles, [key]: { ...tile, building: mode, level: 1 } };
  s.stats = { ...s.stats, built: s.stats.built + 1 };
  s.buildMode = null;
  s.selection = key;
  recompute(s);
  const eff = s.eff[key] ?? 0;
  log(
    s,
    t('log.place', {
      name: tr(def.name),
      rich: def.terrain && tile.richness ? t('log.placeRich', { n: tile.richness }) : '',
    }),
    'build',
  );
  if (eff <= 0.02) {
    toast(s, t('toast.offgrid'), 'bad');
  } else {
    toast(s, t('toast.operational', { name: tr(def.name) }), 'good');
  }
  s.lastUndo = undo;
  checkObjectives(s);
  endCheck(s);
  return s;
}

function demolish(s0: GameState, key: string): GameState {
  const tile = s0.tiles[key];
  if (!tile?.building || tile.building === 'core') return s0;
  const def = BUILDINGS[tile.building];
  const level = levelOf(tile);
  const s = draftState(s0);
  const undo = { ...s0, lastUndo: null };
  s.resources = { ...s.resources };
  const refund = (cost: Partial<Record<ResourceId, number>>) => {
    const partial: Partial<Record<ResourceId, number>> = {};
    for (const [k, v] of Object.entries(cost)) {
      partial[k as ResourceId] = Math.floor((v ?? 0) * 0.4);
    }
    grantResources(s, partial);
  };
  refund(def.cost);
  for (let paid = 1; paid < level; paid += 1) refund(upgradeCost(def, paid));
  s.tiles = { ...s.tiles, [key]: { ...tile, building: null } };
  s.stats = { ...s.stats, demolitions: s.stats.demolitions + 1 };
  s.buildMode = null;
  log(s, t('log.demolish', { name: tr(def.name) }), 'info');
  toast(s, t('toast.demolished'), 'info');
  recompute(s);
  s.lastUndo = undo;
  return s;
}

function upgrade(s0: GameState, key: string): GameState {
  const tile = s0.tiles[key];
  const def = tile?.building ? BUILDINGS[tile.building] : null;
  if (!tile || !def || def.upgradable === false) return s0;
  const level = levelOf(tile);
  if (level >= MAX_LEVEL) {
    const s = draftState(s0);
    toast(s, t('toast.maxLevel'), 'info');
    return s;
  }
  const cost = upgradeCost(def, level);
  if (!canPay(s0.resources, cost)) {
    const s = draftState(s0);
    toast(s, t('toast.poorUpgrade'), 'bad');
    return s;
  }
  const s = draftState(s0);
  const undo = { ...s0, lastUndo: null };
  payCost(s.resources, cost);
  s.tiles = { ...s.tiles, [key]: { ...tile, level: level + 1 } };
  recompute(s);
  log(s, t('log.upgrade', { name: tr(def.name), n: level + 1 }), 'build');
  toast(s, t('toast.upgrade', { name: tr(def.name), n: level + 1 }), 'good');
  s.lastUndo = undo;
  checkObjectives(s);
  endCheck(s);
  return s;
}

function orderCrew(s0: GameState, role: CrewRole): GameState {
  if (s0.status !== 'playing' || s0.crewOrders[role] > 0) return s0;
  if (!s0.crew.some((member) => member.id === role && member.alive)) return s0;
  const s = draftState(s0);
  s.crewOrders[role] = 5;

  if (role === 'engineer') {
    s.modifiers = [
      ...s.modifiers.filter((modifier) => modifier.id !== 'crew-engineer'),
      {
        id: 'crew-engineer',
        label: t('crew.order.engineer'),
        cycles: 3,
        effect: { power: 1.3 },
      },
    ];
    log(s, t('crew.order.engineerLog'), 'good');
    toast(s, t('crew.order.engineerToast'), 'good');
  } else if (role === 'botanist') {
    grantResources(s, { food: 45, biomass: 30 });
    s.resources.water = Math.max(0, s.resources.water - 10);
    log(s, t('crew.order.botanistLog'), 'good');
    toast(s, t('crew.order.botanistToast'), 'good');
  } else if (role === 'medic') {
    s.morale = clamp(s.morale + 15, 0, 100);
    log(s, t('crew.order.medicLog'), 'good');
    toast(s, t('crew.order.medicToast'), 'good');
  } else {
    grantResources(s, { research: 50 });
    s.nextEventIn = Math.min(s.nextEventIn, 12);
    log(s, t('crew.order.xenologistLog'), 'info');
    toast(s, t('crew.order.xenologistToast'), 'info');
  }

  clampResources(s.resources);
  recompute(s);
  checkObjectives(s);
  return s;
}

function buyTech(s0: GameState, id: string): GameState {
  const tech = TECH_MAP[id];
  if (!tech) return s0;
  const s = draftState(s0);
  if (s.techs.includes(id)) return s0;
  if (tech.requires && !tech.requires.every((r) => s.techs.includes(r))) {
    toast(s, t('toast.prereq'), 'bad');
    return s;
  }
  if (s.resources.research < tech.cost) {
    toast(s, t('toast.poorResearch', { n: tech.cost }), 'bad');
    return s;
  }
  s.resources.research -= tech.cost;
  s.techs.push(id);
  log(s, t('log.tech', { name: tr(tech.name) }), 'good');
  toast(s, t('toast.tech', { name: tr(tech.name) }), 'good');
  recompute(s);
  checkObjectives(s);
  return s;
}

function chooseMission(s0: GameState, choice: MissionChoice): GameState {
  if (s0.mission.status !== 'choice') return s0;
  const s = draftState(s0);
  s.lastUndo = null;
  s.mission = { ...s.mission, status: 'complete', choice };
  s.doctrine = choice === 'cargo' ? 'orbital' : 'xeno';

  if (choice === 'cargo') {
    grantResources(s, { metal: 80, crystal: 40, food: 30, water: 20 });
    log(s, t('mission.cargoLog'), 'good');
    toast(s, t('mission.cargoToast'), 'good');
  } else {
    if (hasTech(s, 'xeno-bio')) {
      grantResources(s, { research: 40 });
      log(s, t('mission.signalFallbackLog'), 'good');
    } else {
      s.techs.push('xeno-bio');
      log(s, t('mission.signalLog'), 'good');
    }
    toast(s, t('mission.signalToast'), 'good');
  }

  grantMissionUnlock(s);
  recompute(s);
  // The free xeno tech can complete a directive immediately (e.g. six breakthroughs).
  checkObjectives(s);
  clampResources(s.resources);
  return s;
}

function startMission(s0: GameState, id: MissionId): GameState {
  if (id !== nextMissionId(s0.mission.id)) return s0;
  if (s0.mission.status !== 'complete' && s0.mission.status !== 'failed') return s0;
  const s = draftState(s0);
  s.lastUndo = null;
  s.mission = createMission(id, s.sol, s.seed + s.stats.cycles);
  s.threat = createThreat(s, id);
  s.morale = clamp(s.morale + legacyStartMorale(s), 0, 100);
  const def = missionDef(s);
  log(s, t(def.startLogKey), 'event');
  if (def.startToastKey) toast(s, t(def.startToastKey), 'info');
  return s;
}

function startOperation(s0: GameState): GameState {
  if (s0.mission.id !== 'operation' && !isCampaignFinal(s0.mission.id)) return s0;
  if (s0.mission.status !== 'complete' && s0.mission.status !== 'failed') return s0;
  const s = draftState(s0);
  s.lastUndo = null;
  s.mission = createMission('operation', s.sol, s.seed + s.stats.cycles + s.scars.length);
  s.threat = createThreat(s, 'operation');
  s.morale = clamp(s.morale + legacyStartMorale(s), 0, 100);
  const def = missionDef(s);
  log(s, t(def.startLogKey), 'event');
  if (def.startToastKey) toast(s, t(def.startToastKey), 'info');
  return s;
}

function resolveMissionCrisis(s0: GameState, choice: MissionCrisisChoice): GameState {
  if (s0.mission.status !== 'crisis') return s0;
  const s = draftState(s0);
  const def = missionDef(s);
  if (!def.crisis) return s0;

  s.lastUndo = null;
  let outcome: 'success' | 'failure' | null = null;
  const resource = def.crisis.resource;

  if (choice === 'secure') {
    // Always available, but it consumes part of the stock the colony has.
    const paid = Math.min(s.resources[resource], 20);
    s.resources[resource] -= paid;
    s.resources.food += 20;
    s.resources.water += 15;
    s.morale = clamp(s.morale + 5, 0, 100);
    log(s, t('mission.crisis.secureLog'), 'good');
    toast(s, t('mission.crisis.secureToast'), 'good');
  } else if (choice === 'attempt') {
    const passed = s.defense >= def.crisis.threshold;
    outcome = passed ? 'success' : 'failure';
    if (passed) {
      grantResources(s, { [resource]: 55, research: 25 });
      s.morale = clamp(s.morale + 4, 0, 100);
      log(s, t('mission.crisis.attemptSuccessLog'), 'good');
      toast(s, t('mission.crisis.attemptSuccessToast'), 'good');
    } else {
      s.resources[resource] = Math.max(0, s.resources[resource] - 25);
      s.morale = clamp(s.morale - 12, 0, 100);
      s.population = Math.max(1, s.population - 1);
      markCrewLoss(s, syncCrew(s));
      if (def.scar && !s.scars.includes(def.scar)) s.scars.push(def.scar);
      log(s, t('mission.crisis.attemptFailLog'), 'bad');
      toast(s, t('mission.crisis.attemptFailToast'), 'bad');
    }
  } else {
    // A guaranteed exit, paid in supplies and morale rather than blood.
    const paid = Math.min(s.resources[resource], 30);
    s.resources[resource] -= paid;
    s.morale = clamp(s.morale - 8, 0, 100);
    log(s, t('mission.crisis.sacrificeLog'), 'info');
    toast(s, t('mission.crisis.sacrificeToast'), 'info');
  }

  s.mission = { ...s.mission, status: 'active', crisis: choice, crisisOutcome: outcome };
  clampResources(s.resources);
  recompute(s);
  checkObjectives(s);
  endCheck(s);
  return s;
}

function resolveMissionExtraction(s0: GameState, choice: MissionExtractionChoice): GameState {
  if (s0.mission.status !== 'extract') return s0;
  const s = draftState(s0);
  const def = missionDef(s);
  s.lastUndo = null;
  s.mission = { ...s.mission, extraction: choice };

  if (choice === 'leave') {
    grantResources(s, { research: 20 });
    log(s, t('mission.extraction.leaveLog'), 'good');
    toast(s, t('mission.extraction.leaveToast'), 'good');
  } else {
    grantResources(s, { [def.crisis?.resource ?? 'crystal']: 25 });
    s.morale = clamp(s.morale - 4, 0, 100);
    s.nextEventIn = Math.min(s.nextEventIn, 18);
    log(s, t('mission.extraction.stayLog'), 'info');
    toast(s, t('mission.extraction.stayToast'), 'info');
  }

  clampResources(s.resources);
  finishMission(s, def);
  return s;
}

function acceptContract(s0: GameState, id: string): GameState {
  if (s0.contracts.active) return s0;
  const offer = s0.contracts.offers.find((contract) => contract.id === id);
  if (!offer) return s0;
  const s = draftState(s0);
  s.contracts.active = { ...offer, deadlineSol: s.sol + offer.window };
  s.contracts.offers = [];
  log(s, t('contract.acceptLog', { client: t(contractClientKey(offer)) }), 'info');
  toast(s, t('contract.acceptToast', { client: t(contractClientKey(offer)) }), 'good');
  return s;
}

function abandonContract(s0: GameState): GameState {
  const active = s0.contracts.active;
  if (!active) return s0;
  const s = draftState(s0);
  s.contracts.active = null;
  s.contracts.failed += 1;
  s.contracts.offers = makeOffers(s);
  log(s, t('contract.abandonLog', { client: t(contractClientKey(active)) }), 'bad');
  toast(s, t('contract.abandonToast'), 'info');
  if (active.daily) completeDaily(s, 'failed');
  return s;
}

function chooseEvent(s0: GameState, index: number): GameState {
  if (!s0.event) return s0;
  const ev = EVENTS.find((e) => e.id === s0.event?.id);
  const choice = ev?.choices[index];
  if (!ev || !choice) return s0;
  const s = draftState(s0);
  s.lastUndo = null;
  s.event = null;
  s.stats = { ...s.stats, events: s.stats.events + 1 };
  const beforePopulation = s.population;
  const outcome = choice.apply(s);
  if (choice.flags?.length) {
    s.storyFlags = [...new Set([...s.storyFlags, ...choice.flags])];
  }
  if (ev.chain) {
    // The stage flag gates the next beat; the choice flag remembers which
    // reading of it the colony chose, so a later run can be read against it.
    s.storyFlags = [
      ...new Set([...s.storyFlags, `chain-${ev.chain.id}-choice-${index}`]),
    ];
    s.lastStory = ev.id;
  }
  log(s, tr(outcome.text), outcome.kind);
  toast(s, tr(ev.title), outcome.kind === 'bad' ? 'bad' : 'good');
  if (s.population < beforePopulation) markCrewLoss(s, syncCrew(s));
  clampResources(s.resources);
  recompute(s);
  checkObjectives(s);
  endCheck(s);
  return s;
}

function exploreSite(s0: GameState, key: string, choiceIndex: number): GameState {
  const tile = s0.tiles[key];
  if (!tile?.landmark || tile.landmarkUsed) return s0;
  const site = LANDMARKS[tile.landmark];
  const choice = site?.choices[choiceIndex];
  if (!site || !choice) return s0;

  const s = draftState(s0);
  s.lastUndo = null;
  const outcome = choice.apply(s);
  s.tiles = {
    ...s.tiles,
    [key]: { ...s.tiles[key], landmarkUsed: true, landmarkNote: outcome.text },
  };
  recordArchiveXeno(site.id);
  log(s, tr(outcome.text), outcome.kind);
  toast(s, tr(site.name), outcome.kind === 'bad' ? 'bad' : 'good');
  clampResources(s.resources);
  recompute(s);
  checkObjectives(s);
  endCheck(s);
  return s;
}

function resolveFinale(s0: GameState, choice: EndingId): GameState {
  if (s0.finale !== 'choice') return s0;
  if (choice === 'colony' && !campaignComplete(s0)) return s0;
  const s = draftState(s0);
  s.lastUndo = null;
  s.finale = null;
  s.ending = choice;
  s.status = 'won';
  s.speed = 0;
  recordArchiveRun(choice, runScore(s), s.runId);
  log(s, t(`ending.${choice}.log`), 'good');
  toast(s, t(`ending.${choice}.toast`), 'good');
  return s;
}

export function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'start':
      return startGame(action.seed, action.daily ?? null, action.difficulty);
    case 'tick':
      return tick(state);
    case 'speed':
      return { ...state, speed: action.value };
    case 'select':
      return { ...state, selection: action.key, buildMode: null };
    case 'build-mode':
      return {
        ...state,
        buildMode: action.id,
        selection: action.id ? null : state.selection,
      };
    case 'place':
      return place(state, action.key);
    case 'demolish':
      return demolish(state, action.key);
    case 'upgrade':
      return upgrade(state, action.key);
    case 'research':
      return buyTech(state, action.id);
    case 'event-choice':
      return chooseEvent(state, action.index);
    case 'site':
      return exploreSite(state, action.key, action.choice);
    case 'mission-choice':
      return chooseMission(state, action.choice);
    case 'mission-crisis':
      return resolveMissionCrisis(state, action.choice);
    case 'mission-extract':
      return resolveMissionExtraction(state, action.choice);
    case 'mission-start':
      return startMission(state, action.id);
    case 'mission-operation':
      return startOperation(state);
    case 'contract-accept':
      return acceptContract(state, action.id);
    case 'contract-abandon':
      return abandonContract(state);
    case 'crew-order':
      return orderCrew(state, action.role);
    case 'finale':
      return resolveFinale(state, action.choice);
    case 'dismiss-toast':
      return { ...state, toasts: state.toasts.filter((t) => t.id !== action.id) };
    case 'undo':
      return state.lastUndo ? { ...state.lastUndo, lastUndo: null } : state;
    case 'restart': {
      const nextSeed = (Math.imul(state.seed, 1664525) + 1013904223 + state.idSeq) >>> 0;
      return startGame(nextSeed, null, state.difficulty);
    }
    case 'menu':
      clearSave();
      return createIntro();
    default:
      return state;
  }
}

/* ------------------------------ persistence ------------------------------ */

export function isValidSave(parsed: unknown): parsed is GameState {
  if (!parsed || typeof parsed !== 'object') return false;
  const s = parsed as Partial<GameState>;
  if (s.version !== VERSION) return false;
  if (!isFiniteNumber(s.seed)) return false;
  if (s.status !== 'playing' && s.status !== 'won' && s.status !== 'lost') return false;
  if (!s.tiles || typeof s.tiles !== 'object' || Object.keys(s.tiles).length === 0) return false;
  if (!s.resources || typeof s.resources !== 'object') return false;
  if (!Array.isArray(s.log)) return false;
  if (s.event != null && (!s.event || typeof s.event.id !== 'string')) return false;
  return true;
}

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!isValidSave(parsed)) return null;
    // Continue ids after the restored log so React keys never collide.
    const restoredIds = [
      ...(parsed.log ?? []).map((entry) => Number(entry?.id)),
      ...(parsed.toasts ?? []).map((toast) => Number(toast?.id)),
    ].filter((id) => Number.isFinite(id));
    const persistedSeq = Number(parsed.idSeq);
    const baseSeq = Number.isFinite(persistedSeq) ? Math.floor(persistedSeq) : 1;
    parsed.idSeq = Math.max(baseSeq, 1, ...restoredIds.map((id) => id + 1));
    parsed.rng = Number.isFinite(parsed.rng)
      ? parsed.rng >>> 0
      : ((parsed.seed ^ Math.imul(parsed.sol, 2654435761) ^ parsed.cycle) >>> 0) || 1;
    parsed.toasts = [];
    parsed.lastUndo = null;
    parsed.runId =
      typeof parsed.runId === 'string' && parsed.runId
        ? parsed.runId
        : `legacy-${parsed.seed}-${parsed.sol}-${parsed.cycle}`;
    const savedEventId = parsed.event?.id;
    parsed.event =
      savedEventId && EVENTS.some((event) => event.id === savedEventId)
        ? { id: savedEventId }
        : null;
    parsed.threat = parsed.threat ?? null;
    parsed.storyFlags = Array.isArray(parsed.storyFlags)
      ? parsed.storyFlags.filter((flag): flag is string => typeof flag === 'string')
      : [];
    parsed.lastStory = typeof parsed.lastStory === 'string' ? parsed.lastStory : null;
    parsed.finale = parsed.finale === 'choice' && parsed.status === 'playing' ? 'choice' : null;
    parsed.ending =
      parsed.ending === 'escape' || parsed.ending === 'colony'
        ? parsed.ending
        : parsed.status === 'won'
          ? 'escape'
          : null;
    // Migration and damage control: older saves lack rng/idSeq, and a corrupted
    // save must never leave the UI waiting on a modal that cannot render.
    parsed.status = parsed.status === 'won' || parsed.status === 'lost' ? parsed.status : 'playing';
    parsed.speed = Object.keys(SPEEDS).map(Number).includes(parsed.speed) ? parsed.speed : 1;
    parsed.population = Math.max(0, Math.floor(finiteOr(parsed.population, 0)));
    parsed.popCap = Math.max(parsed.population, Math.floor(finiteOr(parsed.popCap, parsed.population)));
    parsed.morale = clamp(finiteOr(parsed.morale, 60), 0, 100);
    parsed.moraleTarget = clamp(finiteOr(parsed.moraleTarget, parsed.morale), 0, 100);
    parsed.hunger = Math.max(0, finiteOr(parsed.hunger, 0));
    parsed.growth = Math.max(0, finiteOr(parsed.growth, 0));
    parsed.sol = Math.max(1, Math.floor(finiteOr(parsed.sol, 1)));
    parsed.cycle = clamp(Math.floor(finiteOr(parsed.cycle, 0)), 0, CYCLES_PER_SOL - 1);
    parsed.nextEventIn = Math.max(1, Math.floor(finiteOr(parsed.nextEventIn, 44)));
    parsed.beaconProgress = clamp(Math.floor(finiteOr(parsed.beaconProgress, 0)), 0, 6);
    for (const res of RESOURCES) parsed.resources[res.id] = finiteOr(parsed.resources[res.id], 0);
    clampResources(parsed.resources);
    if (!parsed.deltas || typeof parsed.deltas !== 'object') parsed.deltas = blank();
    for (const res of RESOURCES) parsed.deltas[res.id] = finiteOr(parsed.deltas[res.id], 0);
    parsed.techs = isStringArray(parsed.techs)
      ? parsed.techs.filter((id) => Boolean(TECH_MAP[id]))
      : [];
    parsed.objectives = isStringArray(parsed.objectives)
      ? parsed.objectives.filter((id) => OBJECTIVES.some((objective) => objective.id === id))
      : [];
    parsed.eventHistory = isStringArray(parsed.eventHistory) ? parsed.eventHistory : [];
    parsed.daily = typeof parsed.daily === 'string' ? parsed.daily : null;
    parsed.selection = typeof parsed.selection === 'string' ? parsed.selection : null;
    parsed.buildMode =
      typeof parsed.buildMode === 'string' && BUILDINGS[parsed.buildMode] ? parsed.buildMode : null;
    parsed.offline = Math.max(0, finiteOr(parsed.offline, 0));
    parsed.eff = parsed.eff && typeof parsed.eff === 'object' ? parsed.eff : {};
    if (!parsed.power || typeof parsed.power !== 'object') {
      parsed.power = { produced: 0, demand: 0, load: 0 };
    }
    if (!parsed.jobs || typeof parsed.jobs !== 'object') {
      parsed.jobs = { total: 0, filled: 0 };
    }
    parsed.stats = {
      built: Math.max(0, finiteOr(parsed.stats?.built, 0)),
      events: Math.max(0, finiteOr(parsed.stats?.events, 0)),
      cycles: Math.max(0, finiteOr(parsed.stats?.cycles, 0)),
      demolitions: Math.max(0, finiteOr(parsed.stats?.demolitions, 0)),
    };
    parsed.modifiers = Array.isArray(parsed.modifiers)
      ? parsed.modifiers.filter(
          (modifier) =>
            modifier &&
            typeof modifier === 'object' &&
            typeof modifier.id === 'string' &&
            isFiniteNumber(modifier.cycles) &&
            Boolean(modifier.effect) &&
            typeof modifier.effect === 'object',
        )
      : [];
    parsed.threat =
      parsed.threat &&
      typeof parsed.threat === 'object' &&
      typeof parsed.threat.id === 'string' &&
      typeof parsed.threat.kind === 'string' &&
      isFiniteNumber(parsed.threat.dueSol)
        ? parsed.threat
        : null;
    parsed.crewOrders = normalizeCrewOrders(parsed.crewOrders);
    parsed.mission = normalizeMission(parsed);
    parsed.doctrine =
      parsed.doctrine === 'orbital' || parsed.doctrine === 'xeno'
        ? parsed.doctrine
        : parsed.mission.choice === 'cargo'
          ? 'orbital'
          : parsed.mission.choice === 'signal'
            ? 'xeno'
            : null;
    parsed.daily = parsed.daily ?? null;
    parsed.difficulty = normalizeDifficulty(parsed.difficulty);
    parsed.unlocks = Array.isArray(parsed.unlocks)
      ? parsed.unlocks.filter((id) => Boolean(UNLOCKS[id]))
      : [];
    parsed.scars = Array.isArray(parsed.scars)
      ? parsed.scars.filter((id) => Boolean(SCARS[id]))
      : [];
    parsed.dailyResult =
      parsed.dailyResult === 'success' || parsed.dailyResult === 'failed'
        ? parsed.dailyResult
        : null;
    parsed.crew = normalizeCrew(parsed);
    const savedContracts = parsed.contracts;
    const savedOffers = Array.isArray(savedContracts?.offers)
      ? savedContracts.offers.filter(
          (offer): offer is Contract =>
            Boolean(offer) &&
            typeof offer === 'object' &&
            typeof offer.id === 'string' &&
            typeof offer.kind === 'string',
        )
      : [];
    const validActive =
      savedContracts?.active &&
      typeof savedContracts.active === 'object' &&
      typeof savedContracts.active.id === 'string'
        ? savedContracts.active
        : null;
    parsed.contracts = savedContracts
      ? {
          active: validActive,
          offers: validActive
            ? savedOffers
            : savedOffers.length
              ? savedOffers
              : parsed.daily
                ? []
                : makeOffers(parsed),
          completed: Math.max(0, finiteOr(savedContracts.completed, 0)),
          failed: Math.max(0, finiteOr(savedContracts.failed, 0)),
        }
      : createContractBoard(parsed);
    if (parsed.event) parsed.finale = null;
    recompute(parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function saveGame(s: GameState) {
  if (s.status === 'intro') return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...s, toasts: [], lastUndo: null }));
  } catch {
    /* storage full or unavailable — the game keeps running */
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}
