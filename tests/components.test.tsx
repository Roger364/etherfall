import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Icon, IconPaths } from '../src/components/Icon';
import { LangSwitch } from '../src/components/LangSwitch';
import { Toasts } from '../src/components/Toasts';
import { GameProvider } from '../src/game/store';
import { LangProvider } from '../src/game/i18nProvider';

describe('components-basic', () => {
  it('Icon renders svg', () => {
    const { container } = render(<Icon name="metal" />);
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('Icon uses fallback for unknown', () => {
    const { container } = render(<Icon name="nope" />);
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('Icon size prop', () => {
    const { container } = render(<Icon name="metal" size={32} />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('width')).toBe('32');
  });

  it('IconPaths renders g', () => {
    const { container } = render(<svg><IconPaths name="crystal" /></svg>);
    expect(container.querySelector('g')).not.toBeNull();
  });

  it('LangSwitch renders select with options', () => {
    render(<LangProvider><LangSwitch /></LangProvider>);
    const select = screen.getByRole('combobox');
    expect(select).not.toBeNull();
    expect(select.querySelectorAll('option').length).toBeGreaterThan(0);
  });

  it('LangSwitch compact', () => {
    render(<LangProvider><LangSwitch compact /></LangProvider>);
    expect(screen.getByRole('combobox')).not.toBeNull();
  });

  it('Toasts renders empty initially', () => {
    const { container } = render(<GameProvider><Toasts /></GameProvider>);
    expect(container.querySelector('.toasts')).not.toBeNull();
  });
});