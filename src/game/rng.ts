import type { GameState } from './types';

/**
 * Advance the run's RNG cursor and return a value in [0, 1).
 *
 * The cursor lives in GameState so a save, a replay and a daily challenge all
 * reproduce the same decisions from the same seed and action sequence.
 */
export function nextRandom(s: GameState): number {
  let x = (s.rng + 0x6d2b79f5) | 0;
  s.rng = x >>> 0;
  let t = Math.imul(x ^ (x >>> 15), 1 | x);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randomInt(s: GameState, maxExclusive: number): number {
  if (maxExclusive <= 0) return 0;
  return Math.floor(nextRandom(s) * maxExclusive);
}

export function randomPick<T>(s: GameState, values: readonly T[]): T {
  if (values.length === 0) throw new Error('randomPick: empty pool');
  return values[randomInt(s, values.length)];
}
