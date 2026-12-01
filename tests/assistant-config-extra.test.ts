import { describe, it, expect } from 'vitest';
import { loadTextSettings, saveTextSettings, effectiveTextSettings } from '../src/game/assistantConfig';
import { startGame } from '../src/game/engine';

describe('assistant-config-extra', () => {
  it('loadTextSettings swallows storage errors', () => {
    const orig = localStorage.getItem;
    try {
      (localStorage as any).getItem = () => { throw new Error('x'); };
      const r = loadTextSettings();
      expect(r).toBeDefined();
    } finally {
      (localStorage as any).getItem = orig;
    }
  });

  it('saveTextSettings swallows storage errors', () => {
    const orig = localStorage.setItem;
    try {
      (localStorage as any).setItem = () => { throw new Error('x'); };
      expect(() => saveTextSettings({ enabled: true, tone: 'calme', detail: 'normal', maxWords: 60, language: 'fr', loreStrict: true, profile: 'standard' } as any)).not.toThrow();
    } finally {
      (localStorage as any).setItem = orig;
    }
  });

  it('effectiveTextSettings daily disables', () => {
    const s = startGame(42) as any;
    s.daily = 'daily-42';
    const r = effectiveTextSettings(s, { enabled: true, tone: 'calme', detail: 'normal', maxWords: 60, language: 'fr', loreStrict: true, profile: 'standard' } as any);
    expect(r.enabled).toBe(false);
  });
});