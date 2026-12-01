import { describe, it, expect, beforeEach } from 'vitest';
import {
  CAMPAIGN_ORDER,
  MISSION_MODIFIERS,
  modifierFor,
  missionDef,
  missionModifier,
  nextMissionId,
  isCampaignFinal,
  campaignComplete,
  isMissionDecision,
  missionProgress,
  missionWindow,
  crisisSol,
  missionDeadline,
  missionUnlock,
  missionScar,
  createThreat,
  createMission,
  normalizeMission,
} from '../src/game/mission';
import { startGame } from '../src/game/engine';
import type { GameState, MissionId } from '../src/game/types';

describe('mission', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function state(): GameState {
    return startGame(42) as GameState;
  }

  it('CAMPAIGN_ORDER has 7 entries', () => {
    expect(CAMPAIGN_ORDER.length).toBe(7);
  });

  it('MISSION_MODIFIERS has expected keys', () => {
    expect(Object.keys(MISSION_MODIFIERS).length).toBeGreaterThan(0);
    expect(MISSION_MODIFIERS['clear-skies']).toBeDefined();
  });

  it('modifierFor returns a pool entry', () => {
    for (const id of CAMPAIGN_ORDER) {
      const m = modifierFor(id, 1, 1);
      expect(typeof m).toBe('string');
      expect(MISSION_MODIFIERS[m] ?? (MISSION_MODIFIERS as any)[m]).toBeDefined();
    }
    const op = modifierFor('operation', 2, 3);
    expect(typeof op).toBe('string');
  });

  it('missionDef returns a def', () => {
    const s = state();
    for (const id of CAMPAIGN_ORDER) {
      s.mission.id = id;
      const def = missionDef(s);
      expect(def).toBeDefined();
      expect(typeof def.titleKey).toBe('string');
    }
    s.mission.id = 'operation';
    expect(missionDef(s)).toBeDefined();
  });

  it('missionModifier returns def or null', () => {
    const s = state();
    s.mission.modifier = null;
    expect(missionModifier(s)).toBeNull();
    s.mission.modifier = 'clear-skies';
    expect(missionModifier(s)).not.toBeNull();
    s.mission.modifier = 'nonexistent';
    expect(missionModifier(s)).toBeNull();
  });

  it('nextMissionId returns next or null', () => {
    expect(nextMissionId('first-breath')).toBe('glass-flesh');
    expect(nextMissionId('last-dawn')).toBeNull();
    expect(nextMissionId('operation')).toBeNull();
  });

  it('isCampaignFinal', () => {
    expect(isCampaignFinal('last-dawn')).toBe(true);
    expect(isCampaignFinal('first-breath')).toBe(false);
  });

  it('campaignComplete', () => {
    const s = state();
    s.unlocks = [];
    s.mission.id = 'first-breath';
    s.mission.status = 'active';
    expect(campaignComplete(s)).toBe(false);
    s.unlocks = ['beacon-codex'];
    expect(campaignComplete(s)).toBe(true);
    s.unlocks = [];
    s.mission.id = 'last-dawn';
    s.mission.status = 'complete';
    expect(campaignComplete(s)).toBe(true);
  });

  it('isMissionDecision', () => {
    expect(isMissionDecision('choice')).toBe(true);
    expect(isMissionDecision('crisis')).toBe(true);
    expect(isMissionDecision('extract')).toBe(true);
    expect(isMissionDecision('active')).toBe(false);
  });

  it('missionProgress returns done/total/steps', () => {
    const s = state();
    const p = missionProgress(s);
    expect(typeof p.done).toBe('number');
    expect(typeof p.total).toBe('number');
    expect(Array.isArray(p.steps)).toBe(true);
    expect(p.steps.length).toBe(p.total);
    for (const step of p.steps) {
      expect(typeof step.id).toBe('string');
      expect(typeof step.done).toBe('boolean');
    }
  });

  it('missionProgress for glass-flesh branches by doctrine', () => {
    for (const doctrine of [null, 'orbital', 'xeno'] as any) {
      const s = state();
      s.mission.id = 'glass-flesh';
      s.doctrine = doctrine;
      const p = missionProgress(s);
      expect(p.total).toBe(3);
    }
  });

  it('missionWindow is at least 1', () => {
    const s = state();
    for (const id of CAMPAIGN_ORDER) {
      s.mission.id = id;
      const w = missionWindow(s);
      expect(w).toBeGreaterThanOrEqual(1);
    }
  });

  it('missionWindow applies modifier window', () => {
    const s = state();
    s.mission.id = 'first-breath';
    s.mission.modifier = 'lockdown';
    const w = missionWindow(s);
    expect(w).toBeGreaterThanOrEqual(1);
  });

  it('crisisSol', () => {
    const s = state();
    const cs = crisisSol(s);
    expect(typeof cs).toBe('number');
    expect(cs).toBeGreaterThanOrEqual(s.mission.startSol);
  });

  it('missionDeadline', () => {
    const s = state();
    const dl = missionDeadline(s);
    expect(dl).toBe(s.mission.startSol + missionWindow(s));
  });

  it('missionUnlock', () => {
    const s = state();
    // first-breath cargo/signal
    s.mission.id = 'first-breath';
    s.mission.choice = 'cargo';
    expect(missionUnlock(s)).toBe('orbital-logistics');
    s.mission.choice = 'signal';
    expect(missionUnlock(s)).toBe('xeno-archive');
    s.mission.choice = null;
    expect(missionUnlock(s)).toBeUndefined();
    // glass-flesh unlock function
    s.mission.id = 'firefly-ball';
    s.mission.crisis = 'attempt';
    s.mission.crisisOutcome = 'success';
    expect(missionUnlock(s)).toBe('hydroponic-memory');
    s.mission.crisisOutcome = 'failure';
    expect(missionUnlock(s)).toBe('veteran-crew');
    // static unlock
    s.mission.id = 'crystal-heist';
    expect(missionUnlock(s)).toBe('resonance-map');
  });

  it('missionScar', () => {
    const s = state();
    s.mission.id = 'first-breath';
    expect(missionScar(s)).toBe('lost-cargo');
  });

  it('createThreat returns null for first-breath', () => {
    const s = state();
    s.mission.id = 'first-breath';
    expect(createThreat(s)).toBeNull();
  });

  it('createThreat returns a threat for other missions', () => {
    const s = state();
    for (const id of CAMPAIGN_ORDER.slice(1)) {
      s.mission.id = id;
      const t = createThreat(s, id);
      expect(t).not.toBeNull();
      if (t) {
        expect(typeof t.id).toBe('string');
        expect(typeof t.kind).toBe('string');
        expect(typeof t.dueSol).toBe('number');
        expect(typeof t.defense).toBe('number');
      }
    }
  });

  it('createMission defaults', () => {
    const m = createMission();
    expect(m.id).toBe('first-breath');
    expect(m.status).toBe('active');
    expect(m.choice).toBeNull();
    expect(m.startSol).toBe(1);
    expect(m.modifier).not.toBeNull();
    const m2 = createMission('operation', 5, 7);
    expect(m2.id).toBe('operation');
    expect(m2.startSol).toBe(5);
  });

  it('normalizeMission with existing mission', () => {
    const s = state();
    s.mission = {
      id: 'glass-flesh',
      status: 'active',
      choice: null,
      startSol: 3,
      modifier: 'ash-fall',
      crisis: 'gamble' as any,
      crisisOutcome: 'success',
      extraction: 'leave',
    };
    const nm = normalizeMission(s);
    expect(nm.id).toBe('glass-flesh');
    expect(nm.crisis).toBe('attempt');
    expect(nm.crisisOutcome).toBe('success');
    expect(nm.extraction).toBe('leave');
    expect(nm.modifier).toBe('ash-fall');
  });

  it('normalizeMission with invalid id defaults to first-breath', () => {
    const s = state();
    s.mission = { ...s.mission, id: 'bogus' as any };
    const nm = normalizeMission(s);
    expect(nm.id).toBe('first-breath');
  });

  it('normalizeMission with crisis legacy values', () => {
    const s = state();
    for (const c of ['secure', 'attempt', 'sacrifice']) {
      s.mission = { ...s.mission, crisis: c as any, crisisOutcome: null };
      const nm = normalizeMission(s);
      expect(nm.crisis).toBe(c);
    }
    s.mission = { ...s.mission, crisis: 'other' as any, crisisOutcome: 'nope' as any };
    const nm = normalizeMission(s);
    expect(nm.crisis).toBeNull();
    expect(nm.crisisOutcome).toBeNull();
  });

  it('normalizeMission without mission (legacy save)', () => {
    const s = state();
    (s as any).mission = null;
    // ensure first-breath steps not all done (default state likely not)
    const nm = normalizeMission(s);
    expect(nm).toBeDefined();
    expect(['active', 'complete', 'failed']).toContain(nm.status);
  });

  it('normalizeMission legacy: complete if all steps done', () => {
    const s = state();
    (s as any).mission = null;
    // make first-breath steps pass
    s.objectives = ['solar', 'bio', 'water'];
    s.sol = 5;
    const nm = normalizeMission(s);
    expect(nm.status).toBe('complete');
  });

  it('normalizeMission legacy: failed if sol past window', () => {
    const s = state();
    (s as any).mission = null;
    s.objectives = [];
    s.sol = 100;
    const nm = normalizeMission(s);
    expect(nm.status).toBe('failed');
  });

  it('missionDef falls back to first-breath for unknown id', () => {
    const s = state();
    s.mission.id = 'bogus' as any;
    const def = missionDef(s);
    expect(def).toBeDefined();
    expect(def.titleKey).toBe('mission.title');
  });

  it('missionModifier returns null when modifier null', () => {
    const s = state();
    s.mission.modifier = null;
    expect(missionModifier(s)).toBeNull();
  });

  it('steps test functions execute', () => {
    const s = state();
    for (const id of CAMPAIGN_ORDER) {
      s.mission.id = id;
      const def = missionDef(s);
      const steps = def.steps(s);
      expect(Array.isArray(steps)).toBe(true);
      for (const step of steps) {
        expect(typeof step.test(s)).toBe('boolean');
      }
    }
    // operation
    s.mission.id = 'operation';
    const opDef = missionDef(s);
    for (const step of opDef.steps(s)) expect(typeof step.test(s)).toBe('boolean');
  });

  it('glass-flesh steps by doctrine', () => {
    for (const doctrine of [null, 'orbital', 'xeno'] as any) {
      const s = state();
      s.mission.id = 'glass-flesh';
      s.doctrine = doctrine;
      const def = missionDef(s);
      const steps = def.steps(s);
      for (const step of steps) expect(typeof step.test(s)).toBe('boolean');
    }
  });

  it('createThreat defense scaling', () => {
    const s = state();
    s.sol = 5;
    s.mission.id = 'last-dawn';
    const t = createThreat(s, 'last-dawn');
    expect(t).not.toBeNull();
    if (t) {
      expect(t.dueSol).toBe(6);
    }
  });

  it('modifierFor determinism', () => {
    expect(modifierFor('first-breath', 1, 1)).toBe(modifierFor('first-breath', 1, 1));
  });
});