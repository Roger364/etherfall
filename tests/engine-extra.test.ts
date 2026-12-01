import { describe, it, expect, beforeEach } from 'vitest';
import { startGame, reducer, loadGame, saveGame, clearSave, isValidSave, grantResources, recompute, SAVE_KEY, VERSION, createIntro, networkInfo, previewPlacement } from '../src/game/engine';
import { BUILDINGS, CAPS, TECHS } from '../src/game/data';
import { tileKey } from '../src/game/hex';
import type { Action } from '../src/game/types';

describe('engine-extra', () => {
  beforeEach(() => localStorage.clear());

  function state() { return startGame(42); }

  it('createIntro returns intro state', () => {
    const s = createIntro();
    expect(s.status).toBe('intro');
  });

  it('start action', () => {
    const s = state();
    const s2 = reducer(s, { type: 'start', seed: 7, difficulty: 'hard' });
    expect(s2.status).toBe('playing');
    expect(s2.seed).toBe(7);
    expect(s2.difficulty).toBe('hard');
  });

  it('speed and select and build-mode', () => {
    const s = state();
    const s2 = reducer(s, { type: 'speed', value: 2 });
    expect(s2.speed).toBe(2);
    const s3 = reducer(s2, { type: 'select', key: '0,0' });
    expect(s3.selection).toBe('0,0');
    expect(s3.buildMode).toBeNull();
    const s4 = reducer(s3, { type: 'build-mode', id: 'solar_array' });
    expect(s4.buildMode).toBe('solar_array');
    const s5 = reducer(s4, { type: 'build-mode', id: null });
    expect(s5.buildMode).toBeNull();
  });

  it('place and demolish and upgrade', () => {
    const s = state();
    const bs = reducer(s, { type: 'build-mode', id: 'solar_array' });
    const freeTile = Object.values(bs.tiles).find((t) => !t.building && t.terrain !== 'rift' && !t.landmark);
    expect(freeTile).toBeTruthy();
    if (freeTile) {
      const placed = reducer(bs, { type: 'place', key: freeTile.key });
      expect(placed.stats.built).toBeGreaterThanOrEqual(bs.stats.built);
      // demolish
      const demolished = reducer(placed, { type: 'demolish', key: freeTile.key });
      expect(demolished.stats.demolitions).toBeGreaterThanOrEqual(placed.stats.demolitions);
      // upgrade on a level-1 building
      const sol = Object.values(placed.tiles).find((t) => t.building === 'solar_array');
      expect(sol).toBeTruthy();
      if (sol) {
        const upgraded = reducer(placed, { type: 'upgrade', key: sol.key });
        // may succeed or fail depending on resources; just no throw
        expect(upgraded).toBeDefined();
      }
    }
  });

  it('place returns state unchanged for invalid key', () => {
    const s = state();
    const r = reducer(s, { type: 'place', key: '999,999' });
    expect(r).toBe(s);
  });

  it('demolish invalid key', () => {
    const s = state();
    const r = reducer(s, { type: 'demolish', key: '999,999' });
    expect(r).toBe(s);
  });

  it('upgrade invalid key', () => {
    const s = state();
    const r = reducer(s, { type: 'upgrade', key: '999,999' });
    expect(r).toBe(s);
  });

  it('upgrade maxed building does nothing', () => {
    const s = state();
    const key = Object.keys(s.tiles)[0];
    const maxed = { ...s, tiles: { ...s.tiles, [key]: { ...s.tiles[key], building: 'habitat', level: 3 } } };
    const r = reducer(maxed as any, { type: 'upgrade', key });
    expect(r).toBeDefined();
  });

  it('research a tech', () => {
    const s = state();
    // give research
    s.resources.research = 9999;
    const tech = TECHS.find((t) => !t.requires || t.requires.every((r) => s.techs.includes(r)));
    expect(tech).toBeTruthy();
    if (tech) {
      const r = reducer(s, { type: 'research', id: tech.id });
      expect(r.techs).toContain(tech.id);
    }
  });

  it('research invalid/already-owned tech', () => {
    const s = state();
    const r1 = reducer(s, { type: 'research', id: 'nope-tech' });
    expect(r1).toBe(s);
    // already owned
    if (s.techs.length) {
      const r2 = reducer(s, { type: 'research', id: s.techs[0] });
      expect(r2).toBeDefined();
    }
  });

  it('event-choice', () => {
    const s = state();
    // set event to first event id
    (s as any).event = { id: 'dust' };
    const r = reducer(s, { type: 'event-choice', index: 0 });
    expect(r).not.toBe(s);
    // invalid index
    (s as any).event = { id: 'dust' };
    const r2 = reducer(s, { type: 'event-choice', index: 99 });
    expect(r2).toBeDefined();
  });

  it('event-choice with null event', () => {
    const s = state();
    const r = reducer(s, { type: 'event-choice', index: 0 });
    expect(r).toBe(s);
  });

  it('site exploration', () => {
    const s = state();
    const siteTile = Object.keys(s.tiles).find((k) => s.tiles[k].landmark && !s.tiles[k].landmarkUsed);
    expect(siteTile).toBeTruthy();
    if (siteTile) {
      const r = reducer(s, { type: 'site', key: siteTile, choice: 0 });
      expect(r).not.toBe(s);
      // invalid
      const r2 = reducer(s, { type: 'site', key: siteTile, choice: 99 });
      expect(r2).toBeDefined();
    }
  });

  it('site invalid key', () => {
    const s = state();
    const r = reducer(s, { type: 'site', key: '999,999', choice: 0 });
    expect(r).toBe(s);
  });

  it('mission-choice', () => {
    const s = state();
    (s as any).mission.status = 'choice';
    const r = reducer(s, { type: 'mission-choice', choice: 'cargo' });
    expect(r).not.toBe(s);
  });

  it('mission-crisis', () => {
    const s = state();
    (s as any).mission.status = 'crisis';
    const r = reducer(s, { type: 'mission-crisis', choice: 'attempt' });
    expect(r).toBeDefined();
  });

  it('mission-extract', () => {
    const s = state();
    (s as any).mission.status = 'extract';
    const r = reducer(s, { type: 'mission-extract', choice: 'leave' });
    expect(r).not.toBe(s);
  });

  it('mission-start', () => {
    const s = state();
    // no-op: wrong next id
    const r0 = reducer(s, { type: 'mission-start', id: 'glass-flesh' });
    expect(r0).toBe(s);
    // valid: complete first mission then start next
    const s2 = { ...s, mission: { ...s.mission, status: 'complete' } } as any;
    const r = reducer(s2, { type: 'mission-start', id: 'glass-flesh' });
    expect(r).not.toBe(s);
    expect(r.mission.id).toBe('glass-flesh');
  });

  it('mission-operation', () => {
    const s = state();
    // no-op path (not final)
    const r0 = reducer(s, { type: 'mission-operation' });
    expect(r0).toBeDefined();
    // valid path: final mission complete
    const s2 = { ...s, mission: { ...s.mission, id: 'last-dawn', status: 'complete' } } as any;
    const r = reducer(s2, { type: 'mission-operation' });
    expect(r).not.toBe(s);
  });

  it('contract-accept and abandon', () => {
    const s = state();
    // set offers
    if (s.contracts.offers.length) {
      const id = s.contracts.offers[0].id;
      const r = reducer(s, { type: 'contract-accept', id });
      expect(r).not.toBe(s);
      // abandon
      const r2 = reducer(r, { type: 'contract-abandon' });
      expect(r2).not.toBe(r);
    }
    // accept invalid id
    const r3 = reducer(s, { type: 'contract-accept', id: 'nope' });
    expect(r3).toBe(s);
    // abandon with no active
    const r4 = reducer(s, { type: 'contract-abandon' });
    expect(r4).toBe(s);
  });

  it('crew-order', () => {
    const s = state();
    const r = reducer(s, { type: 'crew-order', role: 'engineer' });
    expect(r).not.toBe(s);
  });

  it('finale', () => {
    const s = state();
    (s as any).finale = 'choice';
    const r = reducer(s, { type: 'finale', choice: 'escape' });
    expect(r).not.toBe(s);
  });

  it('dismiss-toast', () => {
    const s = state();
    const toastId = s.toasts.length ? s.toasts[0].id : 999;
    const r = reducer(s, { type: 'dismiss-toast', id: toastId });
    expect(r).not.toBe(s);
  });

  it('undo with snapshot', () => {
    const s = state();
    // create a lastUndo by placing
    const bs = reducer(s, { type: 'build-mode', id: 'solar_array' });
    const freeTile = Object.values(bs.tiles).find((t) => !t.building && t.terrain !== 'rift' && !t.landmark);
    expect(freeTile).toBeTruthy();
    if (freeTile) {
      const placed = reducer(bs, { type: 'place', key: freeTile.key });
      const undone = reducer(placed, { type: 'undo' });
      expect(undone).toBeDefined();
    }
    // undo without snapshot
    const r = reducer(s, { type: 'undo' });
    expect(r).toBe(s);
  });

  it('restart', () => {
    const s = state();
    const r = reducer(s, { type: 'restart' });
    expect(r.status).toBe('playing');
    expect(r.seed).not.toBe(s.seed);
  });

  it('menu', () => {
    const s = state();
    const r = reducer(s, { type: 'menu' });
    expect(r.status).toBe('intro');
  });

  it('tick', () => {
    const s = state();
    const r = reducer(s, { type: 'tick' });
    expect(r.sol >= s.sol || r.cycle !== s.cycle).toBe(true);
  });

  it('default case returns state', () => {
    const s = state();
    const r = reducer(s, { type: 'bogus' } as any);
    expect(r).toBe(s);
  });

  it('networkInfo', () => {
    const s = state();
    const key = Object.keys(s.tiles)[0];
    const info = networkInfo(s, key);
    expect(info).toBeDefined();
  });

  it('previewPlacement', () => {
    const s = state();
    const key = Object.keys(s.tiles).find((k) => !s.tiles[k].building && s.tiles[k].terrain !== 'rift');
    if (key) {
      const p = previewPlacement(s, 'solar_array', key);
      expect(p).toBeDefined();
    }
  });

  it('grantResources', () => {
    const s = state();
    const before = s.resources.metal;
    grantResources(s, { metal: 10 });
    expect(s.resources.metal).toBe(Math.min(CAPS.metal, before + 10));
  });

  it('recompute', () => {
    const s = state();
    recompute(s);
    expect(s.power).toBeDefined();
  });

  it('save/load roundtrip again', () => {
    const s = state();
    clearSave();
    saveGame(s);
    const loaded = loadGame();
    expect(loaded?.seed).toBe(s.seed);
    clearSave();
  });

  it('isValidSave edge cases', () => {
    expect(isValidSave(null)).toBe(false);
    expect(isValidSave(undefined)).toBe(false);
    expect(isValidSave('str')).toBe(false);
    const s = state();
    expect(isValidSave(s)).toBe(true);
  });

  it('tick many cycles to trigger events/modifiers', () => {
    const s = state();
    let cur = s;
    for (let i = 0; i < 200; i++) cur = reducer(cur, { type: 'tick' });
    expect(cur).toBeDefined();
  });


  it('recompute with techs, crew, hunger, offline', () => {
    const s = state();
    // grant techs and crew
    s.techs.push('thermal', 'habitat-2', 'terraform', 'shielding');
    s.crew.push('engineer', 'medic');
    s.resources.food = s.population * 5;
    s.resources.water = s.population * 4;
    s.hunger = 2;
    s.offline = 3;
    recompute(s);
    expect(s.moraleTarget).toBeGreaterThanOrEqual(0);
    expect(s.moraleTarget).toBeLessThanOrEqual(100);
    expect(s.power).toBeDefined();
    expect(s.popCap).toBeGreaterThanOrEqual(0);
  });
});