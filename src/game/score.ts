import type { GameState } from './types';

/** A readable score: speed, choices and colony health, not just stockpiles. */
export function runScore(s: GameState): number {
  const missionBonus = s.mission.status === 'complete' ? 140 : 0;
  const score =
    s.objectives.length * 120 +
    s.techs.length * 80 +
    s.contracts.completed * 90 +
    s.stats.built * 10 +
    s.population * 40 +
    Math.round(s.morale * 2) +
    missionBonus -
    s.scars.length * 60 -
    Math.round(s.stats.cycles * 0.5);
  return Math.max(0, Math.round(score));
}

export function runRank(score: number): 'S' | 'A' | 'B' | 'C' {
  if (score >= 1800) return 'S';
  if (score >= 1300) return 'A';
  if (score >= 900) return 'B';
  return 'C';
}
