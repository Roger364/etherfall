import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Board } from '../src/components/Board';
import { Cosmos } from '../src/components/Cosmos';
import { GameProvider } from '../src/game/store';
import { LangProvider } from '../src/game/i18nProvider';

describe('board-cosmos', () => {
  it('Board renders', () => {
    const { container } = render(<LangProvider><GameProvider><Board /></GameProvider></LangProvider>);
    expect(container).not.toBeNull();
  });

  it('Cosmos renders', () => {
    const { container } = render(<LangProvider><GameProvider><Cosmos /></GameProvider></LangProvider>);
    expect(container).not.toBeNull();
  });
});