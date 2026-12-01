import { vi } from 'vitest';
import '@testing-library/jest-dom/vitest';

// Mock localStorage
const store: Record<string, string> = {};
const mockLocalStorage = {
  getItem: vi.fn((key: string) => store[key] ?? null),
  setItem: vi.fn((key: string, value: string) => { store[key] = value; }),
  removeItem: vi.fn((key: string) => { delete store[key]; }),
  clear: vi.fn(() => { Object.keys(store).forEach(k => delete store[k]); }),
  get length() { return Object.keys(store).length; },
  key: vi.fn((i: number) => Object.keys(store)[i] ?? null),
};
Object.defineProperty(globalThis, 'localStorage', { value: mockLocalStorage });

// Mock AudioContext
class MockAudioContext {
  state = 'running';
  destination = {};
  createOscillator() { return { connect: () => {}, start: () => {}, stop: () => {}, frequency: { value: 0 }, type: 'sine' }; }
  createGain() { return { connect: () => {}, gain: { value: 1, setValueAtTime: () => {} } }; }
  createBuffer() { return { getChannelData: () => new Float32Array(0) }; }
  createBufferSource() { return { connect: () => {}, start: () => {}, stop: () => {}, buffer: null }; }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
}
Object.defineProperty(globalThis, 'AudioContext', { value: MockAudioContext });

// Mock window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});
