import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from 'react';
import { SPEEDS } from './data';
import { createIntro, loadGame, reducer, saveGame } from './engine';
import { isMissionDecision } from './mission';
import type { Action, GameState } from './types';

interface Ctx {
  state: GameState;
  dispatch: React.Dispatch<Action>;
}

const GameCtx = createContext<Ctx | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => loadGame() ?? createIntro());
  const latestState = useRef(state);
  latestState.current = state;

  const speed = state.speed;
  const missionPaused = isMissionDecision(state.mission.status);
  const running =
    state.status === 'playing' && !state.event && !state.finale && !missionPaused && speed > 0;

  useEffect(() => {
    if (!running) return;
    const ms = SPEEDS[speed] ?? 3000;
    const id = window.setInterval(() => dispatch({ type: 'tick' }), ms);
    return () => window.clearInterval(id);
  }, [running, speed]);

  const saveTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    window.clearTimeout(saveTimer.current);
    if (state.status === 'intro') return;
    const decisive = state.status !== 'playing' || Boolean(state.event) || Boolean(state.finale);
    if (decisive) {
      saveGame(state);
      return;
    }
    saveTimer.current = window.setTimeout(() => saveGame(state), 600);
    return () => window.clearTimeout(saveTimer.current);
  }, [state]);

  useEffect(() => {
    const flush = () => {
      window.clearTimeout(saveTimer.current);
      const current = latestState.current;
      if (current.status !== 'intro') saveGame(current);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Dev-only inspection hook: lets the board and the simulation be debugged from the console.
  useEffect(() => {
    if (import.meta.env.DEV) {
      (window as unknown as { __aether?: unknown }).__aether = { state, dispatch };
    }
  }, [state]);

  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <GameCtx.Provider value={value}>{children}</GameCtx.Provider>;
}

export function useGame() {
  const ctx = useContext(GameCtx);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}

export type { GameState };
