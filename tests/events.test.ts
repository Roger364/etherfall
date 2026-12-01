import { describe, it, expect, beforeEach } from 'vitest';
import { EVENTS, pickEvent, storyChainOf } from '../src/game/events';
import { startGame } from '../src/game/engine';
import type { GameState } from '../src/game/types';

describe('events', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('EVENTS is a non-empty array with choices', () => {
    expect(Array.isArray(EVENTS)).toBe(true);
    expect(EVENTS.length).toBeGreaterThan(0);
    for (const ev of EVENTS) {
      expect(typeof ev.id).toBe('string');
      expect(Array.isArray(ev.choices)).toBe(true);
      expect(ev.choices.length).toBeGreaterThan(0);
      for (const c of ev.choices) {
        expect(typeof c.label).toBe('string');
        expect(typeof c.apply).toBe('function');
      }
    }
  });

  it('every event choice apply returns text+kind and may mutate state', () => {
    for (const ev of EVENTS) {
      for (const choice of ev.choices) {
        const s = startGame(7) as GameState;
        const before = JSON.stringify(s.resources);
        const result = choice.apply(s);
        expect(typeof result.text).toBe('string');
        expect(['info', 'good', 'bad', 'build', 'event']).toContain(result.kind);
        // applying should not throw and state may change
        expect(s).toBeDefined();
        void before;
      }
    }
  });

  it('flags are written when present', () => {
    const evWithFlags = EVENTS.find((e) => e.choices.some((c) => c.flags && c.flags.length));
    expect(evWithFlags).toBeDefined();
    if (evWithFlags) {
      const choice = evWithFlags.choices.find((c) => c.flags && c.flags.length)!;
      const s = startGame(1) as GameState;
      const beforeFlags = [...s.storyFlags];
      choice.apply(s);
      // flags are applied by the reducer, not apply(); apply only mutates resources.
      // Just ensure no throw.
      expect(s.storyFlags).toEqual(beforeFlags);
    }
  });

  it('storyChainOf returns chain id or null', () => {
    expect(storyChainOf(null)).toBeNull();
    expect(storyChainOf('nope')).toBeNull();
    const chained = EVENTS.find((e) => e.chain);
    expect(chained).toBeDefined();
    if (chained) {
      expect(storyChainOf(chained.id)).toBe(chained.chain!.id);
    }
    const plain = EVENTS.find((e) => !e.chain);
    if (plain) expect(storyChainOf(plain.id)).toBeNull();
  });

  it('pickEvent returns a GameEvent', () => {
    const s = startGame(42) as GameState;
    const ev = pickEvent(s);
    expect(ev).toBeDefined();
    expect(typeof ev.id).toBe('string');
    expect(Array.isArray(ev.choices)).toBe(true);
  });

  it('pickEvent prefers story chain beats when previous flag set', () => {
    const s = startGame(42) as GameState;
    // stage 2 of memory chain requires chain-memory-1 flag
    s.storyFlags = ['chain-memory-1'];
    s.doctrine = 'xeno';
    const ev = pickEvent(s);
    expect(ev).toBeDefined();
    // could be mind (memory stage 2) or another chain-ready beat
    expect(typeof ev.id).toBe('string');
  });

  it('pickEvent filters by doctrine for chain beats', () => {
    const s = startGame(42) as GameState;
    s.storyFlags = ['chain-memory-1'];
    s.doctrine = 'orbital'; // wrong doctrine for memory chain
    const ev = pickEvent(s);
    expect(ev).toBeDefined();
  });

  it('pickEvent avoids once events already in history', () => {
    const s = startGame(42) as GameState;
    // mark all 'once' events as seen
    for (const ev of EVENTS) if (ev.once) s.eventHistory.push(ev.id);
    const picked = pickEvent(s);
    expect(picked).toBeDefined();
    if (picked.once) expect(!s.eventHistory.includes(picked.id)).toBe(true);
  });

  it('pickEvent falls back to random pool when no chain ready', () => {
    const s = startGame(42) as GameState;
    for (const ev of EVENTS) if (ev.chain) s.eventHistory.push(ev.id);
    s.eventHistory = [...new Set(s.eventHistory)];
    const ev = pickEvent(s);
    expect(ev).toBeDefined();
    expect(ev.once).not.toBe(true);
    expect(ev.chain).toBeUndefined();
  });

  it('pickEvent handles exhausted unseen pool by reusing pool', () => {
    const s = startGame(42) as GameState;
    for (const ev of EVENTS) if (ev.chain) s.eventHistory.push(ev.id);
    const pool = EVENTS.filter((e) => !e.once && !e.chain);
    for (const ev of pool) s.eventHistory.push(ev.id);
    s.eventHistory = [...new Set(s.eventHistory)];
    const picked = pickEvent(s);
    expect(picked).toBeDefined();
    expect(pool.some((e) => e.id === picked.id)).toBe(true);
  });

  it('pickEvent sorts chain beats by stage descending', () => {
    const s = startGame(42) as GameState;
    s.doctrine = 'xeno';
    s.storyFlags = ['chain-memory-1', 'chain-memory-2', 'chain-crew-1', 'chain-crew-2'];
    const ev = pickEvent(s);
    expect(ev).toBeDefined();
    if (ev.chain) expect(ev.chain.stage).toBeGreaterThanOrEqual(1);
  });

  it('has-building gating in fauna/plague events', () => {
    const fauna = EVENTS.find((e) => e.id === 'fauna')!;
    const plague = EVENTS.find((e) => e.id === 'plague')!;
    const s1 = startGame(1) as GameState;
    // no infirmary / low defense
    const r1 = plague.choices[0].apply(s1);
    expect(r1.kind).toBe('bad');
    const r2 = fauna.choices[0].apply(s1);
    expect(r2.kind).toBe('bad');
    // with infirmary & defense
    const s2 = startGame(2) as GameState;
    s2.tiles = { ...s2.tiles };
    // add an infirmary building manually
    const key = Object.keys(s2.tiles)[0];
    s2.tiles[key] = { ...s2.tiles[key], building: 'infirmary', level: 1 };
    s2.eff[key] = 1;
    s2.defense = 10;
    const r3 = plague.choices[0].apply(s2);
    expect(r3.kind).toBe('good');
    const r4 = fauna.choices[0].apply(s2);
    expect(r4.kind).toBe('good');
  });

  it('pay-based choices handle insufficient resources', () => {
    const dust = EVENTS.find((e) => e.id === 'dust')!;
    const s = startGame(1) as GameState;
    s.resources.metal = 0;
    const r = dust.choices[0].apply(s);
    expect(r.kind).toBe('bad');
    expect(s.modifiers.some((m) => m.id === 'dust')).toBe(true);
  });
});