import { describe, it, expect } from 'vitest';
import { detectLang } from '../src/game/i18n';

describe('i18n-detect', () => {
  it('falls back to fr for unknown navigator language', () => {
    const orig = navigator.language;
    Object.defineProperty(navigator, 'language', { value: 'zz-ZZ', writable: true, configurable: true });
    const r = detectLang();
    Object.defineProperty(navigator, 'language', { value: orig, writable: true, configurable: true });
    expect(r).toBe('fr');
  });
});