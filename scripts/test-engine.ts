import { startGame, reducer, loadGame, saveGame, clearSave, isValidSave, grantResources, recompute, SAVE_KEY, VERSION } from '../src/game/engine';
import { createIntro } from '../src/game/engine';
import { randomPick } from '../src/game/rng';
import { placementIssue } from '../src/game/placement';
import { BUILDINGS, CAPS } from '../src/game/data';
import { DIRS, tileKey } from '../src/game/hex';
import type { Action } from '../src/game/types';

// Minimal localStorage mock for bun
const store: Record<string, string> = {};
(globalThis as any).localStorage = {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => { store[k] = v; },
  removeItem: (k: string) => { delete store[k]; },
};

let failures = 0;
function assert(cond: boolean, msg: string) {
  if (!cond) { console.error('FAIL:', msg); failures++; }
  else console.log('OK:', msg);
}

// Test 1: startGame produces a playing state
const s0 = startGame(42, undefined, 'normal');
assert(s0.status === 'playing', 'startGame status playing');
assert(s0.seed === 42, 'startGame seed');
assert(typeof s0.tiles === 'object' && Object.keys(s0.tiles).length > 0, 'startGame tiles');

// Test 2: tick increments cycle
const s1 = reducer(s0, { type: 'tick' });
assert(s1.cycle === (s0.cycle + 1) % 12 || s1.cycle === 0, 'tick advances cycle');
assert(s1.sol >= s0.sol, 'tick sol non-decreasing');

// Test 3: undo snapshot
const withBuild = reducer(s0, { type: 'build-mode', id: 'solar_array' });
// find a free tile
const freeTile = Object.values(withBuild.tiles).find((t) => !t.building && t.terrain !== 'rift');
if (freeTile) {
  const placed = reducer(withBuild, { type: 'place', key: freeTile.key });
  assert(placed.stats.built >= withBuild.stats.built, 'place increments built');
  const undone = reducer(placed, { type: 'undo' });
  assert(undone.stats.built === withBuild.stats.built, 'undo restores built count');
}

// Test 4: isValidSave rejects bad data
assert(!isValidSave(null), 'isValidSave null');
assert(!isValidSave({}), 'isValidSave empty');
assert(!isValidSave({ version: VERSION, seed: 1, status: 'intro', tiles: {}, resources: {}, population: 1, sol: 1, cycle: 0, techs: [], log: [] }), 'isValidSave rejects intro');
assert(!isValidSave({ version: VERSION, seed: 1, status: 'playing', tiles: {}, resources: {}, population: 1, sol: 1, cycle: 0, techs: [], log: [] }), 'isValidSave rejects empty tiles');
assert(isValidSave(s0), 'isValidSave accepts valid state');

// Test 5: save/load roundtrip
clearSave();
saveGame(s0);
const loaded = loadGame();
assert(loaded !== null, 'loadGame returns state');
assert(loaded?.seed === 42, 'loadGame seed preserved');
assert(loaded?.status === 'playing', 'loadGame status playing');
clearSave();

// Test 6: menu resets
const menu = reducer(s0, { type: 'menu' });
assert(menu.status === 'intro', 'menu resets to intro');

// Test 7: identical seeds and actions replay identically
function replay(seed: number, actions: Action[]) {
  let state = startGame(seed);
  for (const action of actions) state = reducer(state, action);
  return JSON.stringify({
    runId: state.runId,
    rng: state.rng,
    idSeq: state.idSeq,
    nextEventIn: state.nextEventIn,
    event: state.event?.id ?? null,
    offers: state.contracts.offers.map((offer) => offer.id),
    log: state.log.map((entry) => [entry.id, entry.text]),
    resources: state.resources,
    sol: state.sol,
    cycle: state.cycle,
    stats: state.stats,
  });
}
const ticks: Action[] = Array.from({ length: 12 }, () => ({ type: 'tick' }));
assert(startGame(42).runId === startGame(42).runId, 'runId deterministic for same seed');
assert(replay(42, ticks) === replay(42, ticks), 'same seed and actions replay identically');

// Test 8: reloading keeps the persisted id cursor
const seqState = startGame(7);
store[SAVE_KEY] = JSON.stringify({
  ...seqState,
  log: [{ id: 2, sol: 1, text: 'old', kind: 'info' }],
  toasts: [],
  idSeq: 50,
});
assert(loadGame()?.idSeq === 50, 'loadGame preserves persisted idSeq');
clearSave();

// Test 9: toast ids also advance the cursor
store[SAVE_KEY] = JSON.stringify({
  ...seqState,
  log: [],
  toasts: [{ id: 60, text: 'old', kind: 'info' }],
  idSeq: 50,
});
assert(loadGame()?.idSeq === 61, 'loadGame accounts for toast ids');
clearSave();

// Test 10: an empty random pool fails loudly instead of returning undefined
let emptyPoolThrew = false;
try { randomPick(s0, []); } catch { emptyPoolThrew = true; }
assert(emptyPoolThrew, 'randomPick rejects empty pools');

// Test 11: a rejected upgrade never mutates the input state
const baseState = startGame(11);
const firstKey = Object.keys(baseState.tiles)[0];
const maxed = {
  ...baseState,
  tiles: {
    ...baseState.tiles,
    [firstKey]: { ...baseState.tiles[firstKey], building: 'habitat', level: 3 },
  },
};
const beforeSeq = maxed.idSeq;
const beforeToasts = maxed.toasts.length;
const firstUpgrade = reducer(maxed, { type: 'upgrade', key: firstKey });
const secondUpgrade = reducer(maxed, { type: 'upgrade', key: firstKey });
assert(maxed.idSeq === beforeSeq, 'upgrade leaves input idSeq untouched');
assert(maxed.toasts.length === beforeToasts, 'upgrade leaves input toasts untouched');
assert(
  firstUpgrade.idSeq === secondUpgrade.idSeq &&
    JSON.stringify(firstUpgrade.toasts) === JSON.stringify(secondUpgrade.toasts),
  'rejected upgrade replays identically',
);

// Test 12: corrupted saves are repaired instead of freezing the game
store[SAVE_KEY] = JSON.stringify({ ...s0, event: { id: 'event-that-does-not-exist' } });
assert(loadGame()?.event === null, 'loadGame drops unknown event ids');
clearSave();

store[SAVE_KEY] = JSON.stringify({
  ...s0,
  speed: 99,
  beaconProgress: 42,
  resources: { ...s0.resources, metal: null },
  stats: { built: 'bad', events: 3, cycles: 0, demolitions: 0 },
  power: { produced: 999, demand: 999, load: 999 },
});
const repaired = loadGame();
assert(repaired?.speed === 1, 'loadGame falls back to safe speed');
assert(repaired?.beaconProgress === 6, 'loadGame clamps beacon progress');
assert(repaired?.resources.metal === 0, 'loadGame repairs non-finite resources');
assert(repaired?.stats.built === 0, 'loadGame repairs non-finite stats');
assert(repaired?.power.produced === s0.power.produced, 'loadGame recomputes derived power');
clearSave();

store[SAVE_KEY] = JSON.stringify({ ...s0, event: { id: 7 } });
assert(!isValidSave(JSON.parse(store[SAVE_KEY])), 'isValidSave rejects malformed event ids');
clearSave();

const legacySave = { ...s0 } as Record<string, unknown>;
delete legacySave.rng;
delete legacySave.idSeq;
store[SAVE_KEY] = JSON.stringify(legacySave);
const legacyLoaded = loadGame();
assert(Number.isFinite(legacyLoaded?.rng) && (legacyLoaded?.idSeq ?? 0) >= 1, 'pre-RNG saves still load');
clearSave();

// Test 13: repairable values are accepted by the validator and repaired on load
store[SAVE_KEY] = JSON.stringify({
  ...s0,
  population: -1,
  sol: 0,
  cycle: -5,
  techs: [7],
});
const recovered = loadGame();
assert(recovered?.population === 0, 'loadGame repairs negative population');
assert(recovered?.sol === 1, 'loadGame repairs sol');
assert(recovered?.cycle === 0, 'loadGame repairs cycle');
assert(recovered?.techs.length === 0, 'loadGame repairs non-string techs');
clearSave();

store[SAVE_KEY] = JSON.stringify({ ...s0, modifiers: [{ id: 'bad', cycles: 1 }] });
const modifierLoaded = loadGame();
assert(
  modifierLoaded !== null && modifierLoaded.modifiers.length === 0,
  'loadGame drops modifiers without effect',
);
clearSave();

store[SAVE_KEY] = JSON.stringify({
  ...s0,
  contracts: { active: 'foo', offers: [], completed: 0, failed: 0 },
});
const contractLoaded = loadGame();
assert(contractLoaded?.contracts.active === null, 'loadGame drops corrupt active contract');
clearSave();

// Test 14: shared placement rules and clamped rewards
const doctrineDef = Object.values(BUILDINGS).find((def) => def.requiresDoctrine);
const freeKey = Object.keys(s0.tiles).find(
  (key) => !s0.tiles[key].building && s0.tiles[key].terrain !== 'rift' && !s0.tiles[key].landmark,
);
if (doctrineDef && freeKey) {
  const wrongDoctrine = {
    ...s0,
    doctrine: doctrineDef.requiresDoctrine === 'orbital' ? 'xeno' : 'orbital',
  } as typeof s0;
  assert(
    placementIssue(wrongDoctrine, doctrineDef.id, freeKey) === 'doctrine',
    'shared placement rule enforces doctrine',
  );
}
const capped = startGame(43);
capped.resources.metal = CAPS.metal;
grantResources(capped, { metal: 999 });
assert(capped.resources.metal === CAPS.metal, 'grantResources clamps caps');
const unknownKey = startGame(44);
grantResources(unknownKey, { alien: 5 } as never);
assert(!('alien' in unknownKey.resources), 'grantResources ignores unknown resource keys');
const nanKey = startGame(45);
const metalBefore = nanKey.resources.metal;
const foodBefore = nanKey.resources.food;
const crystalBefore = nanKey.resources.crystal;
grantResources(nanKey, { metal: NaN, food: Infinity, crystal: 7 } as never);
assert(
  nanKey.resources.metal === metalBefore && nanKey.resources.food === foodBefore,
  'grantResources ignores non-finite reward values',
);
assert(
  nanKey.resources.crystal === crystalBefore + 7,
  'grantResources applies finite reward values',
);

const noBeacon = { ...s0, beaconProgress: 6, finale: null, event: null } as typeof s0;
assert(reducer(noBeacon, { type: 'tick' }).finale === null, 'finale requires a live beacon');
const freeAdjacent = DIRS.map(([dq, dr]) => tileKey(dq, dr)).filter(
  (key) => s0.tiles[key] && !s0.tiles[key].building && s0.tiles[key].terrain !== 'rift',
);
assert(freeAdjacent.length >= 2, 'finale fixture has two free adjacent tiles');
if (freeAdjacent.length >= 2) {
  const [beaconKey, solarKey] = freeAdjacent;
  const withBeacon = {
    ...s0,
    beaconProgress: 6,
    finale: null,
    event: null,
    tiles: {
      ...s0.tiles,
      [beaconKey]: { ...s0.tiles[beaconKey]!, building: 'beacon', level: 1 },
      [solarKey]: { ...s0.tiles[solarKey]!, building: 'solar_array', level: 3 },
    },
  } as typeof s0;
  recompute(withBeacon);
  assert((withBeacon.eff[beaconKey] ?? 0) >= 0.5, 'finale fixture beacon is powered');
  assert(reducer(withBeacon, { type: 'tick' }).finale === 'choice', 'finale opens when beacon is powered');
}

console.log(failures === 0 ? '\nENGINE TESTS OK' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);