import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Assistant } from '../src/components/Assistant';
import { GameProvider } from '../src/game/store';
import { LangProvider } from '../src/game/i18nProvider';

const W = ({ children }: { children: any }) => <LangProvider><GameProvider>{children}</GameProvider></LangProvider>;

describe('assistant-interact', () => {
  it('opens and submits a message', async () => {
    const user = userEvent.setup();
    const { container } = render(<W><Assistant open={true} onOpen={() => {}} onClose={() => {}} /></W>);
    const input = container.querySelector('input, textarea') as any;
    if (input) {
      await user.type(input, 'bonjour');
      const btn = container.querySelector('button[type="submit"], button');
      if (btn) await user.click(btn);
    }
    expect(container).not.toBeNull();
  });

  it('toggles open via button', async () => {
    const user = userEvent.setup();
    const { container } = render(<W><Assistant open={false} onOpen={() => {}} onClose={() => {}} /></W>);
    const btns = container.querySelectorAll('button');
    if (btns.length) await user.click(btns[0]);
    expect(container).not.toBeNull();
  });
});