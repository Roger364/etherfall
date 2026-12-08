import { vi, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';

// Mock localStorage (configurable so tests can override safely)
const store: Record<string, string> = {};
const mockLocalStorage = {
  getItem: vi.fn((key: string) => store[key] ?? null),
  setItem: vi.fn((key: string, value: string) => { store[key] = value; }),
  removeItem: vi.fn((key: string) => { delete store[key]; }),
  clear: vi.fn(() => { Object.keys(store).forEach(k => delete store[k]); }),
  get length() { return Object.keys(store).length; },
  key: vi.fn((i: number) => Object.keys(store)[i] ?? null),
};
Object.defineProperty(globalThis, 'localStorage', { value: mockLocalStorage, configurable: true, writable: true });

// Reset localStorage state + mock call history between tests
afterEach(() => {
  mockLocalStorage.clear();
  vi.clearAllMocks();
});

// Mock AudioContext
class MockAudioContext {
  state = 'running';
  destination = {};
  currentTime = 0;
  createOscillator() { return { connect: () => {}, start: () => {}, stop: () => {}, frequency: { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, linearRampToValueAtTime: () => {} }, type: 'sine', detune: { value: 0 } }; }
  createGain() { return { connect: () => {}, gain: { value: 1, setValueAtTime: () => {}, cancelScheduledValues: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} } }; }
  createBuffer() { return { getChannelData: () => new Float32Array(1024) }; }
  createBufferSource() { return { connect: () => {}, start: () => {}, stop: () => {}, buffer: null }; }
  createBiquadFilter() { return { connect: () => {}, type: 'lowpass', frequency: { value: 0 }, Q: { value: 0 } }; }
  createDynamicsCompressor() { return { connect: () => {}, threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 }, release: { value: 0 } }; }
  createStereoPanner() { return { connect: () => {}, pan: { value: 0 } }; }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
}
Object.defineProperty(globalThis, 'AudioContext', { value: MockAudioContext });

// The Worker chain test runs in the node environment, where window and Element
// do not exist; keep the jsdom-only helpers behind guards so the shared setup
// works for both environments.
if (typeof window !== 'undefined') {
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
}

// Mock scroll helpers for jsdom
if (typeof Element !== 'undefined') {
  if (typeof Element.prototype.scrollTo !== 'function') Element.prototype.scrollTo = function () {};
  if (typeof Element.prototype.scrollIntoView !== 'function') Element.prototype.scrollIntoView = function () {};
}
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'scrollTo', { value: () => {}, writable: true });
}
function makeMockCtx2d() {
  return {
    setTransform: () => {}, clearRect: () => {}, save: () => {}, restore: () => {},
    translate: () => {}, rotate: () => {}, scale: () => {},
    beginPath: () => {}, moveTo: () => {}, lineTo: () => {}, closePath: () => {},
    fill: () => {}, stroke: () => {}, fillRect: () => {}, strokeRect: () => {},
    arc: () => {}, ellipse: () => {}, rect: () => {},
    fillText: () => {}, strokeText: () => {}, measureText: () => ({ width: 0 }),
    drawImage: () => {}, createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    getImageData: () => ({ data: new Uint8ClampedArray(0) }),
    putImageData: () => {}, createPattern: () => null, createImageData: () => ({}),
    globalAlpha: 1, globalCompositeOperation: 'source-over',
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left' as any,
    textBaseline: 'alphabetic' as any, shadowBlur: 0, shadowColor: '', shadowOffsetX: 0, shadowOffsetY: 0,
    canvas: { width: 0, height: 0 },
  };
}
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = function () { return makeMockCtx2d() as any; };
}
if (typeof window !== 'undefined' && !window.requestAnimationFrame) {
  window.requestAnimationFrame = (cb: any) => { setTimeout(() => cb(performance.now()), 0); return 0; };
  window.cancelAnimationFrame = () => {};
}
