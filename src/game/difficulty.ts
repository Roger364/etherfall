import type { Difficulty } from './types';

export interface DifficultyDef {
  /** Multiplier applied to the initial resource stock. */
  startingResources: number;
  /** Multiplier applied to every building output. */
  output: number;
  /** Multiplier applied to food and water consumed by the population. */
  lifeSupport: number;
  /** Sols added to (or removed from) every mission window. */
  missionWindow: number;
  /** Multiplier applied to the delay between random events. */
  eventInterval: number;
  /** Morale adjustment at the start of a run. */
  startMorale: number;
}

export const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard'];

export const DIFFICULTIES: Record<Difficulty, DifficultyDef> = {
  easy: {
    startingResources: 1.3,
    output: 1.2,
    lifeSupport: 0.8,
    missionWindow: 1,
    eventInterval: 1.35,
    startMorale: 6,
  },
  normal: {
    startingResources: 1,
    output: 1,
    lifeSupport: 1,
    missionWindow: 0,
    eventInterval: 1,
    startMorale: 0,
  },
  hard: {
    startingResources: 0.8,
    output: 0.85,
    lifeSupport: 1.2,
    missionWindow: -1,
    eventInterval: 0.75,
    startMorale: -6,
  },
};

export function normalizeDifficulty(value: unknown): Difficulty {
  return value === 'easy' || value === 'normal' || value === 'hard' ? value : 'normal';
}

export function difficultyFor(value: unknown): DifficultyDef {
  return DIFFICULTIES[normalizeDifficulty(value)];
}

const STORAGE_KEY = 'aetherfall.difficulty';

export function readDifficulty(): Difficulty {
  try {
    return normalizeDifficulty(localStorage.getItem(STORAGE_KEY));
  } catch {
    return 'normal';
  }
}

export function writeDifficulty(value: Difficulty): void {
  try {
    localStorage.setItem(STORAGE_KEY, normalizeDifficulty(value));
  } catch {
    /* preference only — the selected difficulty is still used for this run */
  }
}
