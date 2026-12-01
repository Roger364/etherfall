import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { startGame, saveGame, clearSave } from '../src/game/engine';
import App from '../src/App';
import { GameProvider } from '../src/game/store';
import { LangProvider } from '../src/game/i18nProvider';
import { Assistant } from '../src/components/Assistant';

const W = ({ children }: { children: any }) => <LangProvider><GameProvider>{children}</GameProvider></LangProvider>;

function seed(mutate: (s: any) => void) {
  clearSave();
  const s = startGame(99) as any;
  mutate(s);
  saveGame(s);
}

describe('state-variant rendering', () => {
  beforeEach(() => clearSave());

  it('App with active event', () => {
    seed((s) => { s.event = { id: 'dust' }; });
    const { container } = render(<W><App /></W>);
    expect(container).not.toBeNull();
  });

  it('App with mission choice status', () => {
    seed((s) => { s.mission.status = 'choice'; });
    const { container } = render(<W><App /></W>);
    expect(container).not.toBeNull();
  });

  it('App with mission crisis status', () => {
    seed((s) => { s.mission.status = 'crisis'; });
    const { container } = render(<W><App /></W>);
    expect(container).not.toBeNull();
  });

  it('App with mission extract status', () => {
    seed((s) => { s.mission.status = 'extract'; });
    const { container } = render(<W><App /></W>);
    expect(container).not.toBeNull();
  });

  it('App with finale choice', () => {
    seed((s) => { s.finale = 'choice'; s.beaconProgress = 6; });
    const { container } = render(<W><App /></W>);
    expect(container).not.toBeNull();
  });

  it('App won status', () => {
    seed((s) => { s.status = 'won'; });
    const { container } = render(<W><App /></W>);
    expect(container).not.toBeNull();
  });

  it('App lost status', () => {
    seed((s) => { s.status = 'lost'; });
    const { container } = render(<W><App /></W>);
    expect(container).not.toBeNull();
  });

  it('Assistant open', () => {
    const { container } = render(<W><Assistant open={true} onOpen={() => {}} onClose={() => {}} /></W>);
    expect(container).not.toBeNull();
  });
});