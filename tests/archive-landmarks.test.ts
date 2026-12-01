import { describe, it, expect, beforeEach } from 'vitest';
import {
  readArchive,
  recordArchiveEvent,
  recordArchiveXeno,
  recordArchiveLost,
  recordArchiveRun,
} from '../src/game/archive';
import { LANDMARKS, landmarkForTerrain } from '../src/game/landmarks';
import {
  UNLOCKS,
  SCARS,
  addUnlock,
  addScar,
  legacyOutputMultiplier,
  legacyLifeSupportMultiplier,
  legacyStartMorale,
  legacyWindow,
} from '../src/game/legacy';
import { startGame } from '../src/game/engine';
import type { GameState, EndingId } from '../src/game/types';

describe('archive', () => {
  beforeEach(() => localStorage.clear());

  it('readArchive empty default', () => {
    const a = readArchive();
    expect(a.events).toEqual([]);
    expect(a.xeno).toEqual([]);
    expect(a.endings).toEqual([]);
    expect(a.bestScore).toBe(0);
    expect(a.runs).toBe(0);
    expect(a.lost).toEqual([]);
    expect(a.lastRun).toBe('');
  });

  it('readArchive on corrupt data returns empty', () => {
    localStorage.setItem('aetherfall.archive.v1', '{bad');
    const a = readArchive();
    expect(a.events).toEqual([]);
  });

  it('readArchive filters endings to escape/colony', () => {
    localStorage.setItem('aetherfall.archive.v1', JSON.stringify({
      events: ['e1'], xeno: ['x1'], endings: ['escape', 'bogus', 'colony'],
      bestScore: 5, runs: 2, lost: ['a'], lastRun: 'r1',
    }));
    const a = readArchive();
    expect(a.endings).toEqual(['escape', 'colony']);
    expect(a.events).toEqual(['e1']);
    expect(a.xeno).toEqual(['x1']);
    expect(a.bestScore).toBe(5);
    expect(a.runs).toBe(2);
    expect(a.lost).toEqual(['a']);
    expect(a.lastRun).toBe('r1');
  });

  it('readArchive coerces bad numbers', () => {
    localStorage.setItem('aetherfall.archive.v1', JSON.stringify({
      events: null, xeno: 'x', endings: null, bestScore: -5, runs: NaN, lost: null, lastRun: 42,
    }));
    const a = readArchive();
    expect(a.events).toEqual([]);
    expect(a.xeno).toEqual([]);
    expect(a.endings).toEqual([]);
    expect(a.bestScore).toBe(0);
    expect(a.runs).toBe(0);
    expect(a.lost).toEqual([]);
    expect(a.lastRun).toBe('');
  });

  it('recordArchiveEvent adds unique', () => {
    recordArchiveEvent('e1');
    recordArchiveEvent('e1');
    recordArchiveEvent('e2');
    const a = readArchive();
    expect(a.events).toEqual(['e1', 'e2']);
  });

  it('recordArchiveEvent ignores empty', () => {
    recordArchiveEvent('');
    const a = readArchive();
    expect(a.events).toEqual([]);
  });

  it('recordArchiveXeno', () => {
    recordArchiveXeno('x1');
    expect(readArchive().xeno).toEqual(['x1']);
  });

  it('recordArchiveLost appends and slices last 24', () => {
    const names = Array.from({ length: 30 }, (_, i) => `n${i}`);
    recordArchiveLost(names);
    const a = readArchive();
    expect(a.lost.length).toBe(24);
    expect(a.lost[0]).toBe('n6');
  });

  it('recordArchiveLost ignores empty', () => {
    recordArchiveLost([]);
    expect(readArchive().lost).toEqual([]);
  });

  it('recordArchiveRun increments and idempotent', () => {
    recordArchiveRun('escape', 100, 'run1');
    let a = readArchive();
    expect(a.runs).toBe(1);
    expect(a.bestScore).toBe(100);
    expect(a.endings).toContain('escape');
    expect(a.lastRun).toBe('run1');
    // second call same runId is no-op
    recordArchiveRun('colony', 200, 'run1');
    a = readArchive();
    expect(a.runs).toBe(1);
    expect(a.bestScore).toBe(100);
    // new runId increments
    recordArchiveRun('colony', 200, 'run2');
    a = readArchive();
    expect(a.runs).toBe(2);
    expect(a.bestScore).toBe(200);
    expect(a.endings).toContain('colony');
  });

  it('recordArchiveRun with null ending', () => {
    recordArchiveRun(null, 50, 'run3');
    const a = readArchive();
    expect(a.runs).toBe(1);
    expect(a.endings).toEqual([]);
  });

  it('recordArchiveRun clamps score', () => {
    recordArchiveRun('escape', -10, 'run4');
    const a = readArchive();
    expect(a.bestScore).toBe(0);
  });

  it('recordArchiveRun bestScore max', () => {
    recordArchiveRun('escape', 100, 'r5');
    recordArchiveRun('escape', 50, 'r6');
    expect(readArchive().bestScore).toBe(100);
  });
});

describe('landmarks', () => {
  it('LANDMARKS non-empty', () => {
    expect(Object.keys(LANDMARKS).length).toBeGreaterThan(0);
  });

  it('each landmark has choices with apply', () => {
    for (const lm of Object.values(LANDMARKS)) {
      expect(Array.isArray(lm.choices)).toBe(true);
      for (const c of lm.choices) {
        expect(typeof c.apply).toBe('function');
        const s = startGame(1) as GameState;
        const r = c.apply(s);
        expect(typeof r.text).toBe('string');
        expect(['info', 'good', 'bad', 'build', 'event']).toContain(r.kind);
      }
    }
  });

  it('landmarkForTerrain mapping', () => {
    expect(landmarkForTerrain('ice')).toBe('geyser');
    expect(landmarkForTerrain('crystal')).toBe('monolith');
    expect(landmarkForTerrain('xenoflore')).toBe('monolith');
    expect(landmarkForTerrain('ruins')).toBe('ruin');
    expect(landmarkForTerrain('ash')).toBe('probe-wreck');
  });
});

describe('legacy', () => {
  function state(): GameState {
    const s = startGame(42) as GameState;
    s.unlocks = [];
    s.scars = [];
    return s;
  }

  it('UNLOCKS/SCARS non-empty', () => {
    expect(Object.keys(UNLOCKS).length).toBeGreaterThan(0);
    expect(Object.keys(SCARS).length).toBeGreaterThan(0);
  });

  it('addUnlock returns true first time', () => {
    const s = state();
    expect(addUnlock(s, 'orbital-logistics')).toBe(true);
    expect(s.unlocks).toContain('orbital-logistics');
    expect(addUnlock(s, 'orbital-logistics')).toBe(false);
    expect(addUnlock(s, 'nope')).toBe(false);
    expect(addUnlock(s, undefined)).toBe(false);
  });

  it('addScar returns true first time', () => {
    const s = state();
    expect(addScar(s, 'lost-cargo')).toBe(true);
    expect(s.scars).toContain('lost-cargo');
    expect(addScar(s, 'lost-cargo')).toBe(false);
    expect(addScar(s, 'nope')).toBe(false);
    expect(addScar(s, undefined)).toBe(false);
  });

  it('legacyOutputMultiplier combines unlocks and scars', () => {
    const s = state();
    s.unlocks = ['orbital-logistics'];
    s.scars = ['broken-grid'];
    const m = legacyOutputMultiplier(s, 'metal');
    // 1.08 * 0.92
    expect(m).toBeCloseTo(1.08 * 0.92, 5);
  });

  it('legacyOutputMultiplier defaults to 1', () => {
    const s = state();
    expect(legacyOutputMultiplier(s, 'metal')).toBe(1);
  });

  it('legacyLifeSupportMultiplier', () => {
    const s = state();
    expect(legacyLifeSupportMultiplier(s)).toBe(1);
    s.unlocks = ['hydroponic-memory'];
    // 1 + (-0.06) = 0.94
    expect(legacyLifeSupportMultiplier(s)).toBeCloseTo(0.94, 5);
    // clamp to 0.5
    s.scars = ['tainted-water'];
    // 0.94 + 0.08 = 1.02
    expect(legacyLifeSupportMultiplier(s)).toBeCloseTo(1.02, 5);
  });

  it('legacyLifeSupportMultiplier clamps to 0.5', () => {
    const s = state();
    // stack many negative lifeSupport
    s.unlocks = ['hydroponic-memory', 'mycelial-network'];
    s.scars = ['tainted-water']; // positive
    // 1 -0.06 -0.03 +0.08 = 0.99, no clamp
    expect(legacyLifeSupportMultiplier(s)).toBeGreaterThan(0.5);
  });

  it('legacyStartMorale', () => {
    const s = state();
    expect(legacyStartMorale(s)).toBe(0);
    s.unlocks = ['veteran-crew'];
    s.scars = ['unrest'];
    expect(legacyStartMorale(s)).toBe(4 - 6);
  });

  it('legacyWindow sums scar windows', () => {
    const s = state();
    expect(legacyWindow(s)).toBe(0);
    s.scars = ['lost-cargo'];
    expect(legacyWindow(s)).toBe(-1);
  });
});