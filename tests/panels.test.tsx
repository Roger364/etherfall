import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LeftPanel } from '../src/components/LeftPanel';
import { RightPanel } from '../src/components/RightPanel';
import { ColonyTab } from '../src/components/ColonyTab';
import { GameProvider } from '../src/game/store';
import { LangProvider } from '../src/game/i18nProvider';

describe('panels', () => {
  it('LeftPanel renders', () => {
    const { container } = render(<LangProvider><GameProvider><LeftPanel /></GameProvider></LangProvider>);
    expect(container).not.toBeNull();
  });

  it('RightPanel renders', () => {
    const { container } = render(<LangProvider><GameProvider><RightPanel /></GameProvider></LangProvider>);
    expect(container).not.toBeNull();
  });

  it('ColonyTab renders', () => {
    const { container } = render(<LangProvider><GameProvider><ColonyTab /></GameProvider></LangProvider>);
    expect(container).not.toBeNull();
  });
});