import type { CrewMember, CrewRole, GameState } from './types';

const ROSTER: { id: CrewRole; name: string }[] = [
  { id: 'engineer', name: 'Mira Voss' },
  { id: 'botanist', name: 'Tao Ren' },
  { id: 'medic', name: 'Iris Vale' },
  { id: 'xenologist', name: 'Kael Orin' },
];

export function createCrewOrders(): Record<CrewRole, number> {
  return { engineer: 0, botanist: 0, medic: 0, xenologist: 0 };
}

export function normalizeCrewOrders(saved?: Partial<Record<CrewRole, number>> | null) {
  return {
    engineer: Math.max(0, Number(saved?.engineer) || 0),
    botanist: Math.max(0, Number(saved?.botanist) || 0),
    medic: Math.max(0, Number(saved?.medic) || 0),
    xenologist: Math.max(0, Number(saved?.xenologist) || 0),
  };
}

export function createCrew(population = 4): CrewMember[] {
  return ROSTER.map((member, index) => ({
    ...member,
    alive: index < Math.min(ROSTER.length, population),
  }));
}

/** Rebuild the fixed roster for old saves, then keep it within the population. */
export function normalizeCrew(s: GameState): CrewMember[] {
  const existing = s.crew ?? [];
  s.crew = ROSTER.map((member, index) => {
    const saved = existing.find((entry) => entry.id === member.id);
    return {
      ...member,
      alive: saved ? saved.alive !== false : index < s.population,
    };
  });
  syncCrew(s);
  return s.crew;
}

export function hasCrew(s: GameState, id: CrewRole) {
  return s.crew.some((member) => member.id === id && member.alive);
}

/** Population losses remove named crew first; generic colonists remain anonymous. */
export function syncCrew(s: GameState): CrewMember[] {
  let alive = s.crew.filter((member) => member.alive).length;
  const lost: CrewMember[] = [];
  for (const member of s.crew) {
    if (alive <= s.population) break;
    if (!member.alive) continue;
    member.alive = false;
    alive -= 1;
    lost.push(member);
  }
  return lost;
}
