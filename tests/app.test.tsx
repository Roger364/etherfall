import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import App from '../src/App';
import { GameProvider } from '../src/game/store';
import { LangProvider } from '../src/game/i18nProvider';

describe('app', () => {
  it('renders intro', () => {
    localStorage.clear();
    const { container } = render(<LangProvider><GameProvider><App /></GameProvider></LangProvider>);
    expect(container).not.toBeNull();
  });
});