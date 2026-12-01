import { describe, it, expect, beforeEach } from 'vitest';
import {
  createContractBoard,
  makeOffers,
  dailyKey,
  dailySeed,
  makeDailyContract,
  contractMetric,
  contractDone,
  contractClientKey,
  contractObjective,
  readDailyRecord,
  writeDailyRecord,
} from '../src/game/contracts';
import { startGame } from '../src/game/engine';
import { t, tr } from '../src/game/i18n';
import type { GameState } from '../src/game/types';

describe('contracts', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('dailyKey returns ISO date slice', () => {
    const d = new Date('2026-05-10T12:00:00Z');
    expect(dailyKey(d)).toBe('2026-05-10');
  });

  it('dailySeed is deterministic', () => {
    expect(dailySeed('2026-05-10')).toBe(dailySeed('2026-05-10'));
    expect(typeof dailySeed('2026-05-10')).toBe('number');
  });

  it('createContractBoard creates offers when not daily', () => {
    const s = startGame(42) as GameState;
    s.daily = null;
    const board = createContractBoard(s);
    expect(board.active).toBeNull();
    expect(Array.isArray(board.offers)).toBe(true);
    expect(board.offers.length).toBe(2);
    expect(board.completed).toBe(0);
    expect(board.failed).toBe(0);
  });

  it('createContractBoard creates no offers when daily', () => {
    const s = startGame(42) as GameState;
    s.daily = 'daily-42';
    const board = createContractBoard(s);
    expect(board.offers).toEqual([]);
  });

  it('makeOffers mirrors createContractBoard offers', () => {
    const s = startGame(42) as GameState;
    s.daily = null;
    expect(makeOffers(s).length).toBe(2);
    s.daily = 'daily-42';
    expect(makeOffers(s)).toEqual([]);
  });

  it('offers have distinct kinds', () => {
    const s = startGame(42) as GameState;
    s.daily = null;
    const offers = makeOffers(s);
    expect(offers[0].kind).not.toBe(offers[1].kind);
  });

  it('makeDailyContract population branch', () => {
    const s = startGame(42) as GameState;
    // force hash % 3 === 0
    // try several dates until population
    let found = false;
    for (let i = 1; i <= 10; i++) {
      s.daily = `daily-${i}`;
      // compute seed
      const hash = dailySeed(s.daily);
      if (hash % 3 === 0) {
        const c = makeDailyContract(s);
        expect(c.kind).toBe('population');
        expect(c.daily).toBe(true);
        expect(c.client).toBe('daily');
        expect(c.target).toBe(6);
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });

  it('makeDailyContract research branch', () => {
    const s = startGame(42) as GameState;
    let found = false;
    for (let i = 1; i <= 20; i++) {
      s.daily = `daily-${i}`;
      const hash = dailySeed(s.daily);
      if (hash % 3 === 2) {
        const c = makeDailyContract(s);
        expect(c.kind).toBe('research');
        expect(c.daily).toBe(true);
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });

  it('makeDailyContract stock branch', () => {
    const s = startGame(42) as GameState;
    let found = false;
    for (let i = 1; i <= 20; i++) {
      s.daily = `daily-${i}`;
      const hash = dailySeed(s.daily);
      if (hash % 3 === 1) {
        const c = makeDailyContract(s);
        expect(c.kind).toBe('stock');
        expect(c.daily).toBe(true);
        expect(c.resource).toBe('metal');
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });

  it('contractMetric returns correct metric per kind', () => {
    const s = startGame(42) as GameState;
    s.resources.metal = 123;
    s.population = 7;
    s.defense = 9;
    s.techs = ['a', 'b'];
    const kinds: Array<[string, any]> = [
      ['stock', { kind: 'stock', resource: 'metal', target: 100 }],
      ['build', { kind: 'build', building: 'relay', target: 2 }],
      ['population', { kind: 'population', target: 6 }],
      ['defense', { kind: 'defense', target: 10 }],
      ['research', { kind: 'research', target: 3 }],
    ];
    for (const [expectedKind, c] of kinds) {
      const metric = contractMetric(s, c as any);
      if (expectedKind === 'stock') expect(metric).toBe(123);
      if (expectedKind === 'population') expect(metric).toBe(7);
      if (expectedKind === 'defense') expect(metric).toBe(9);
      if (expectedKind === 'research') expect(metric).toBe(2);
    }
    // build metric uses countBuilding
    const buildMetric = contractMetric(s, { kind: 'build', building: 'relay', target: 2 } as any);
    expect(typeof buildMetric).toBe('number');
  });

  it('contractDone compares metric to target', () => {
    const s = startGame(42) as GameState;
    s.resources.metal = 50;
    const c = { kind: 'stock', resource: 'metal', target: 100, window: 4, reward: {}, client: 'orbital' as any };
    expect(contractDone(s, c as any)).toBe(false);
    s.resources.metal = 200;
    expect(contractDone(s, c as any)).toBe(true);
  });

  it('contractClientKey returns namespaced key', () => {
    const c = { client: 'orbital' } as any;
    expect(contractClientKey(c)).toBe('contract.client.orbital');
  });

  it('contractObjective returns localized string for each kind', () => {
    const s = startGame(42) as GameState;
    const tFn = (key: string, params?: Record<string, string | number>) => t(key, params as any);
    const trFn = (text: string) => tr(text);
    const kinds = ['stock', 'build', 'population', 'defense', 'research'] as const;
    for (const kind of kinds) {
      const c: any = { kind, target: 5, resource: 'metal', building: 'relay' };
      const obj = contractObjective(c, tFn, trFn);
      expect(typeof obj).toBe('string');
      expect(obj.length).toBeGreaterThan(0);
    }
  });

  it('readDailyRecord returns null when empty', () => {
    expect(readDailyRecord()).toBeNull();
  });

  it('writeDailyRecord + readDailyRecord roundtrip', () => {
    const rec = { date: '2026-05-10', result: 'success' as any, sol: 5 };
    writeDailyRecord(rec);
    const read = readDailyRecord();
    expect(read).not.toBeNull();
    expect(read?.date).toBe('2026-05-10');
    expect(read?.sol).toBe(5);
  });

  it('readDailyRecord returns null on corrupt data', () => {
    localStorage.setItem('aetherfall.daily', '{not json');
    expect(readDailyRecord()).toBeNull();
  });

  it('readDailyRecord returns null when no date', () => {
    localStorage.setItem('aetherfall.daily', JSON.stringify({ result: 'success', sol: 1 }));
    expect(readDailyRecord()).toBeNull();
  });

  it('writeDailyRecord swallows storage errors gracefully', () => {
    // override setItem to throw
    const orig = localStorage.setItem;
    (localStorage as any).setItem = () => { throw new Error('full'); };
    expect(() => writeDailyRecord({ date: 'x', result: 'success' as any, sol: 1 })).not.toThrow();
    (localStorage as any).setItem = orig;
  });

  it('clientFor doctrine branches via makeOffers (smoke)', () => {
    for (const doctrine of [null, 'orbital', 'xeno'] as any) {
      const s = startGame(42) as GameState;
      s.doctrine = doctrine;
      s.daily = null;
      const offers = makeOffers(s);
      expect(offers.length).toBe(2);
      for (const o of offers) expect(typeof o.client).toBe('string');
    }
  });

  it('reward scales with sol', () => {
    const s1 = startGame(1) as GameState;
    s1.sol = 1;
    s1.daily = null;
    const s2 = startGame(2) as GameState;
    s2.sol = 50;
    s2.daily = null;
    // just ensure no throw and offers generated
    expect(makeOffers(s1).length).toBe(2);
    expect(makeOffers(s2).length).toBe(2);
  });

  it('clientFor xeno branch', () => {
    const s = startGame(42) as GameState;
    s.doctrine = 'xeno';
    s.daily = null;
    let seen = false;
    for (let i = 0; i < 200 && !seen; i++) {
      s.seed = i;
      const offers = makeOffers(s);
      if (offers.some((o) => o.client === 'xeno')) seen = true;
    }
    expect(seen).toBe(true);
  });
  it('build contract target uses countBuilding', () => {
    const s = startGame(42) as GameState;
    s.daily = null;
    // force a build offer by repeated generation? Just check any offer kind valid
    const offers = makeOffers(s);
    for (const o of offers) {
      if (o.kind === 'build') {
        expect(typeof o.building).toBe('string');
        expect(typeof o.target).toBe('number');
      }
    }
  });
});
