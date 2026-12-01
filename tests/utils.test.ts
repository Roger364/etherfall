import { describe, it, expect, beforeEach } from 'vitest';
import { runScore, runRank } from '../src/game/score';
import {
  DIFFICULTY_ORDER,
  DIFFICULTIES,
  normalizeDifficulty,
  difficultyFor,
  readDifficulty,
  writeDifficulty,
} from '../src/game/difficulty';
import {
  HEX_SIZE,
  DIRS,
  tileKey,
  parseKey,
  axialToPixel,
  hexDistance,
  hexCorners,
  hash01,
  mulberry32,
} from '../src/game/hex';
import { placementIssue, canPlace } from '../src/game/placement';
import { startGame } from '../src/game/engine';
import { BUILDINGS } from '../src/game/data';
import type { GameState } from '../src/game/types';

describe('score', () => {
  it('runScore computes a number', () => {
    const s = startGame(42) as GameState;
    const sc = runScore(s);
    expect(typeof sc).toBe('number');
    expect(sc).toBeGreaterThanOrEqual(0);
  });

  it('runScore includes mission bonus when complete', () => {
    const s = startGame(42) as GameState;
    const before = runScore(s);
    s.mission.status = 'complete';
    const after = runScore(s);
    expect(after).toBe(before + 140);
  });

  it('runScore subtracts scars', () => {
    const s = startGame(42) as GameState;
    const before = runScore(s);
    s.scars.push('lost-cargo');
    const after = runScore(s);
    expect(after).toBeLessThan(before);
  });

  it('runRank thresholds', () => {
    expect(runRank(2000)).toBe('S');
    expect(runRank(1800)).toBe('S');
    expect(runRank(1500)).toBe('A');
    expect(runRank(1300)).toBe('A');
    expect(runRank(1000)).toBe('B');
    expect(runRank(900)).toBe('B');
    expect(runRank(500)).toBe('C');
  });
});

describe('difficulty', () => {
  beforeEach(() => localStorage.clear());

  it('DIFFICULTY_ORDER', () => {
    expect(DIFFICULTY_ORDER).toEqual(['easy', 'normal', 'hard']);
  });

  it('DIFFICULTIES has all', () => {
    for (const d of DIFFICULTY_ORDER) expect(DIFFICULTIES[d]).toBeDefined();
  });

  it('normalizeDifficulty', () => {
    expect(normalizeDifficulty('easy')).toBe('easy');
    expect(normalizeDifficulty('hard')).toBe('hard');
    expect(normalizeDifficulty('nope')).toBe('normal');
    expect(normalizeDifficulty(null)).toBe('normal');
    expect(normalizeDifficulty(42)).toBe('normal');
  });

  it('difficultyFor', () => {
    expect(difficultyFor('easy').startingResources).toBe(1.3);
    expect(difficultyFor('bogus').startingResources).toBe(1);
  });

  it('readDifficulty/writeDifficulty roundtrip', () => {
    writeDifficulty('hard');
    expect(readDifficulty()).toBe('hard');
    localStorage.clear();
    expect(readDifficulty()).toBe('normal');
  });

  it('readDifficulty swallows errors', () => {
    const orig = localStorage.getItem;
    (localStorage as any).getItem = () => { throw new Error('x'); };
    expect(readDifficulty()).toBe('normal');
    (localStorage as any).getItem = orig;
  });

  it('writeDifficulty swallows errors', () => {
    const orig = localStorage.setItem;
    (localStorage as any).setItem = () => { throw new Error('x'); };
    expect(() => writeDifficulty('easy')).not.toThrow();
    (localStorage as any).setItem = orig;
  });

  it('writeDifficulty normalizes', () => {
    writeDifficulty('bogus' as any);
    expect(readDifficulty()).toBe('normal');
  });
});

describe('hex', () => {
  it('HEX_SIZE', () => {
    expect(HEX_SIZE).toBe(30);
  });

  it('DIRS has 6', () => {
    expect(DIRS.length).toBe(6);
  });

  it('tileKey/parseKey roundtrip', () => {
    expect(tileKey(2, 3)).toBe('2,3');
    expect(parseKey('2,3')).toEqual({ q: 2, r: 3 });
  });

  it('axialToPixel', () => {
    const p = axialToPixel(1, 1);
    expect(typeof p.x).toBe('number');
    expect(typeof p.y).toBe('number');
  });

  it('hexDistance', () => {
    expect(hexDistance(0, 0, 0, 0)).toBe(0);
    expect(hexDistance(0, 0, 1, 0)).toBe(1);
    expect(hexDistance(0, 0, 1, -1)).toBe(1);
  });

  it('hexCorners returns string', () => {
    const c = hexCorners(10);
    expect(typeof c).toBe('string');
    expect(c.split(' ').length).toBe(6);
  });

  it('hash01 in [0,1)', () => {
    const h = hash01('abc', 5);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThan(1);
    expect(hash01('abc', 5)).toBe(hash01('abc', 5));
  });

  it('mulberry32 produces deterministic sequence', () => {
    const r1 = mulberry32(42);
    const r2 = mulberry32(42);
    expect(r1()).toBe(r2());
    expect(r1()).toBe(r2());
    const vals = [r1(), r1(), r1()];
    for (const v of vals) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('placement', () => {
  function state(): GameState {
    return startGame(42) as GameState;
  }

  it('placementIssue unknown for bad building/tile', () => {
    const s = state();
    expect(placementIssue(s, 'nope-building', '0,0')).toBe('unknown');
    expect(placementIssue(s, 'solar_array', '999,999')).toBe('unknown');
  });

  it('placementIssue occupied', () => {
    const s = state();
    const key = Object.keys(s.tiles).find((k) => s.tiles[k].building);
    if (key) {
      const id = s.tiles[key].building!;
      expect(placementIssue(s, id, key)).toBe('occupied');
    }
  });

  it('placementIssue rift', () => {
    const s = state();
    const riftKey = Object.keys(s.tiles).find((k) => s.tiles[k].terrain === 'rift');
    if (riftKey) {
      expect(placementIssue(s, 'solar_array', riftKey)).toBe('rift');
    }
  });

  it('placementIssue landmark', () => {
    const s = state();
    const lmKey = Object.keys(s.tiles).find((k) => s.tiles[k].landmark && !s.tiles[k].landmarkUsed);
    if (lmKey) {
      expect(placementIssue(s, 'solar_array', lmKey)).toBe('landmark');
    }
  });

  it('placementIssue terrain', () => {
    const s = state();
    // find a building with terrain restriction
    const def = Object.values(BUILDINGS).find((b) => b.terrain && b.terrain.length);
    if (def) {
      const wrongTile = Object.keys(s.tiles).find((k) => !def.terrain!.includes(s.tiles[k].terrain));
      if (wrongTile && !s.tiles[wrongTile].building) {
        expect(placementIssue(s, def.id, wrongTile)).toBe('terrain');
      }
    }
  });

  it('placementIssue tech', () => {
    const s = state();
    const def = Object.values(BUILDINGS).find((b) => b.requiresTech);
    if (def) {
      const freeKey = Object.keys(s.tiles).find((k) => !s.tiles[k].building && s.tiles[k].terrain !== 'rift');
      if (freeKey) {
        expect(placementIssue(s, def.id, freeKey)).toBe('tech');
      }
    }
  });

  it('placementIssue doctrine', () => {
    const s = state();
    const def = Object.values(BUILDINGS).find((b) => b.requiresDoctrine);
    if (def) {
      const wrongDoctrine = def.requiresDoctrine === 'orbital' ? 'xeno' : 'orbital';
      const freeKey = Object.keys(s.tiles).find((k) => !s.tiles[k].building && s.tiles[k].terrain !== 'rift');
      if (freeKey) {
        const s2 = { ...s, doctrine: wrongDoctrine } as GameState;
        expect(placementIssue(s2, def.id, freeKey)).toBe('doctrine');
      }
    }
  });

  it('placementIssue unique', () => {
    const s = state();
    const def = Object.values(BUILDINGS).find((b) => b.unique);
    if (def) {
      // place one
      const key = Object.keys(s.tiles).find((k) => !s.tiles[k].building);
      if (key) {
        s.tiles[key] = { ...s.tiles[key], building: def.id };
        const freeKey2 = Object.keys(s.tiles).find((k) => k !== key && !s.tiles[k].building);
        if (freeKey2) {
          expect(placementIssue(s, def.id, freeKey2)).toBe('unique');
        }
      }
    }
  });

  it('placementIssue poor', () => {
    const s = state();
    s.resources.metal = 0;
    s.resources.crystal = 0;
    s.resources.biomass = 0;
    s.resources.water = 0;
    s.resources.food = 0;
    s.resources.research = 0;
    const def = Object.values(BUILDINGS).find((b) => Object.keys(b.cost).length > 0);
    if (def) {
      const freeKey = Object.keys(s.tiles).find((k) => !s.tiles[k].building && s.tiles[k].terrain !== 'rift');
      if (freeKey) {
        // ensure terrain ok
        if (!def.terrain || def.terrain.includes(s.tiles[freeKey].terrain)) {
          expect(placementIssue(s, def.id, freeKey)).toBe('poor');
        }
      }
    }
  });

  it('placementIssue null when ok', () => {
    const s = state();
    // find a cheap buildable
    const def = Object.values(BUILDINGS).find((b) => !b.requiresTech && !b.requiresDoctrine && !b.unique && (!b.terrain || b.terrain.length === 0));
    if (def) {
      // give resources
      for (const r of Object.keys(s.resources)) (s.resources as any)[r] = 9999;
      const freeKey = Object.keys(s.tiles).find((k) => !s.tiles[k].building && s.tiles[k].terrain !== 'rift' && !s.tiles[k].landmark);
      if (freeKey) {
        expect(placementIssue(s, def.id, freeKey)).toBeNull();
        expect(canPlace(s, def.id, freeKey)).toBe(true);
      }
    }
  });

  it('canPlace false for unknown', () => {
    const s = state();
    expect(canPlace(s, 'nope', '0,0')).toBe(false);
  });
});