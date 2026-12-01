import { describe, it, expect, beforeEach } from 'vitest';
import { startGame, reducer, loadGame, saveGame, clearSave, isValidSave, grantResources, recompute, SAVE_KEY, VERSION } from '../src/game/engine';
import { createIntro } from '../src/game/engine';
import { randomPick } from '../src/game/rng';
import { placementIssue } from '../src/game/placement';
import { BUILDINGS, CAPS } from '../src/game/data';
import { DIRS, tileKey } from '../src/game/hex';
import type { Action } from '../src/game/types';

describe('engine', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('startGame produces a playing state', () => {
    const s0 = startGame(42, undefined, 'normal');
    expect(s0.status).toBe('playing');
    expect(s0.seed).toBe(42);
    expect(typeof s0.tiles === 'object' && Object.keys(s0.tiles).length > 0).toBe(true);
  });

  it('tick increments cycle', () => {
    const s0 = startGame(42, undefined, 'normal');
    const s1 = reducer(s0, { type: 'tick' });
    expect(s1.cycle === (s0.cycle + 1) % 12 || s1.cycle === 0).toBe(true);
    expect(s1.sol >= s0.sol).toBe(true);
  });

  it('undo snapshot', () => {
    const s0 = startGame(42, undefined, 'normal');
    const withBuild = reducer(s0, { type: 'build-mode', id: 'solar_array' });
    const freeTile = Object.values(withBuild.tiles).find((t) => !t.building && t.terrain !== 'rift');
    if (freeTile) {
      const placed = reducer(withBuild, { type: 'place', key: freeTile.key });
      expect(placed.stats.built >= withBuild.stats.built).toBe(true);
      const undone = reducer(placed, { type: 'undo' });
      expect(undone.stats.built).toBe(withBuild.stats.built);
    }
  });

  it('isValidSave rejects bad data', () => {
    const s0 = startGame(42, undefined, 'normal');
    expect(isValidSave(null)).toBe(false);
    expect(isValidSave({})).toBe(false);
    expect(isValidSave({ version: VERSION, seed: 1, status: 'intro', tiles: {}, resources: {}, population: 1, sol: 1, cycle: 0, techs: [], log: [] })).toBe(false);
    expect(isValidSave({ version: VERSION, seed: 1, status: 'playing', tiles: {}, resources: {}, population: 1, sol: 1, cycle: 0, techs: [], log: [] })).toBe(false);
    expect(isValidSave(s0)).toBe(true);
  });

  it('save/load roundtrip', () => {
    const s0 = startGame(42, undefined, 'normal');
    clearSave();
    saveGame(s0);
    const loaded = loadGame();
    expect(loaded).not.toBeNull();
    expect(loaded?.seed).toBe(42);
    expect(loaded?.status).toBe('playing');
    clearSave();
  });

  it('menu resets', () => {
    const s0 = startGame(42, undefined, 'normal');
    const menu = reducer(s0, { type: 'menu' });
    expect(menu.status).toBe('intro');
  });

  it('identical seeds and actions replay identically', () => {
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
    const s = startGame(42);
    expect(s.runId).toBe(startGame(42).runId);
    expect(replay(42, ticks)).toBe(replay(42, ticks));
  });

  it('reloading keeps the persisted id cursor', () => {
    const seqState = startGame(7);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...seqState,
      log: [{ id: 2, sol: 1, text: 'old', kind: 'info' }],
      toasts: [],
      idSeq: 50,
    }));
    expect(loadGame()?.idSeq).toBe(50);
    clearSave();
  });

  it('toast ids also advance the cursor', () => {
    const seqState = startGame(7);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...seqState,
      log: [],
      toasts: [{ id: 60, text: 'old', kind: 'info' }],
      idSeq: 50,
    }));
    expect(loadGame()?.idSeq).toBe(61);
    clearSave();
  });

  it('an empty random pool fails loudly', () => {
    const s0 = startGame(42, undefined, 'normal');
    let emptyPoolThrew = false;
    try { randomPick(s0, []); } catch { emptyPoolThrew = true; }
    expect(emptyPoolThrew).toBe(true);
  });

  it('a rejected upgrade never mutates the input state', () => {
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
    expect(maxed.idSeq).toBe(beforeSeq);
    expect(maxed.toasts.length).toBe(beforeToasts);
    expect(firstUpgrade.idSeq === secondUpgrade.idSeq && JSON.stringify(firstUpgrade.toasts) === JSON.stringify(secondUpgrade.toasts)).toBe(true);
  });

  it('corrupted saves are repaired instead of freezing the game', () => {
    const s0 = startGame(42, undefined, 'normal');
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...s0, event: { id: 'event-that-does-not-exist' } }));
    expect(loadGame()?.event).toBeNull();
    clearSave();

    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...s0,
      speed: 99,
      beaconProgress: 42,
      resources: { ...s0.resources, metal: null },
      stats: { built: 'bad', events: 3, cycles: 0, demolitions: 0 },
      power: { produced: 999, demand: 999, load: 999 },
    }));
    const repaired = loadGame();
    expect(repaired?.speed).toBe(1);
    expect(repaired?.beaconProgress).toBe(6);
    expect(repaired?.resources.metal).toBe(0);
    expect(repaired?.stats.built).toBe(0);
    expect(repaired?.power.produced).toBe(s0.power.produced);
    clearSave();

    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...s0, event: { id: 7 } }));
    expect(!isValidSave(JSON.parse(localStorage.getItem(SAVE_KEY)!))).toBe(true);
    clearSave();

    const legacySave = { ...s0 } as Record<string, unknown>;
    delete legacySave.rng;
    delete legacySave.idSeq;
    localStorage.setItem(SAVE_KEY, JSON.stringify(legacySave));
    const legacyLoaded = loadGame();
    expect(Number.isFinite(legacyLoaded?.rng) && (legacyLoaded?.idSeq ?? 0) >= 1).toBe(true);
    clearSave();
  });

  it('repairable values are accepted and repaired on load', () => {
    const s0 = startGame(42, undefined, 'normal');
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...s0,
      population: -1,
      sol: 0,
      cycle: -5,
      techs: [7],
    }));
    const recovered = loadGame();
    expect(recovered?.population).toBe(0);
    expect(recovered?.sol).toBe(1);
    expect(recovered?.cycle).toBe(0);
    expect(recovered?.techs.length).toBe(0);
    clearSave();

    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...s0, modifiers: [{ id: 'bad', cycles: 1 }] }));
    const modifierLoaded = loadGame();
    expect(modifierLoaded !== null && modifierLoaded.modifiers.length === 0).toBe(true);
    clearSave();

    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...s0,
      contracts: { active: 'foo', offers: [], completed: 0, failed: 0 },
    }));
    const contractLoaded = loadGame();
    expect(contractLoaded?.contracts.active).toBeNull();
    clearSave();
  });

  it('shared placement rules and clamped rewards', () => {
    const s0 = startGame(42, undefined, 'normal');
    const doctrineDef = Object.values(BUILDINGS).find((def) => def.requiresDoctrine);
    const freeKey = Object.keys(s0.tiles).find(
      (key) => !s0.tiles[key].building && s0.tiles[key].terrain !== 'rift' && !s0.tiles[key].landmark,
    );
    if (doctrineDef && freeKey) {
      const wrongDoctrine = {
        ...s0,
        doctrine: doctrineDef.requiresDoctrine === 'orbital' ? 'xeno' : 'orbital',
      } as typeof s0;
      expect(placementIssue(wrongDoctrine, doctrineDef.id, freeKey)).toBe('doctrine');
    }
    const capped = startGame(43);
    capped.resources.metal = CAPS.metal;
    grantResources(capped, { metal: 999 });
    expect(capped.resources.metal).toBe(CAPS.metal);
    const unknownKey = startGame(44);
    grantResources(unknownKey, { alien: 5 } as never);
    expect(!('alien' in unknownKey.resources)).toBe(true);
    const nanKey = startGame(45);
    const metalBefore = nanKey.resources.metal;
    const foodBefore = nanKey.resources.food;
    const crystalBefore = nanKey.resources.crystal;
    grantResources(nanKey, { metal: NaN, food: Infinity, crystal: 7 } as never);
    expect(nanKey.resources.metal === metalBefore && nanKey.resources.food === foodBefore).toBe(true);
    expect(nanKey.resources.crystal === crystalBefore + 7).toBe(true);

    const noBeacon = { ...s0, beaconProgress: 6, finale: null, event: null } as typeof s0;
    expect(reducer(noBeacon, { type: 'tick' }).finale).toBeNull();
    const freeAdjacent = DIRS.map(([dq, dr]) => tileKey(dq, dr)).filter(
      (key) => s0.tiles[key] && !s0.tiles[key].building && s0.tiles[key].terrain !== 'rift',
    );
    expect(freeAdjacent.length >= 2).toBe(true);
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
      expect((withBeacon.eff[beaconKey] ?? 0) >= 0.5).toBe(true);
      expect(reducer(withBeacon, { type: 'tick' }).finale).toBe('choice');
    }
  });
});
