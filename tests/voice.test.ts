import { describe, it, expect, beforeEach } from 'vitest';
import { setActiveLang } from '../src/game/i18n';
import { mergeMp3, mergeWav, speechText, speechChunks, splitSpeech } from '../src/game/voice';

function writeAscii(bytes: Uint8Array, offset: number, value: string) {
  for (let index = 0; index < value.length; index += 1) {
    bytes[offset + index] = value.charCodeAt(index);
  }
}

function wav(frames: number, sampleRate = 24000): ArrayBuffer {
  const dataLength = frames * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  writeAscii(bytes, 0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(bytes, 8, 'WAVE');
  writeAscii(bytes, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(bytes, 36, 'data');
  view.setUint32(40, dataLength, true);
  new Int16Array(buffer, 44).fill(1200);
  return buffer;
}

function readAscii(bytes: Uint8Array, offset: number, length: number) {
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

describe('voice', () => {
  beforeEach(() => {
    setActiveLang('fr');
  });

  it('speechText French normalization', () => {
    expect(speechText('Xylos-9 et ÆTHERFALL. R&D +30 %, énergie +12⚡.')).toBe(
      'Xylos neuf et Étherfall. recherche et développement plus 30 pour cent, énergie plus 12 unités d’énergie.',
    );
    expect(speechText('Sol 1, cycle 1/12 : 4/4 colons, moral 70 %, R&D. 50 FE · 15 CR, −3 énergie. Eau (−0.6/cycle).')).toBe(
      'Sol 1, cycle 1 sur 12: 4 sur 4 colons, moral 70 pour cent, recherche et développement. 50 ferrite, 15 cristal, moins 3 énergie. Eau (moins 0,6 par cycle).',
    );
    expect(speechText('Eau −0.6/cycle, moral 70.5 %, rendement 1.25×.')).toBe(
      'Eau moins 0,6 par cycle, moral 70,5 pour cent, rendement 1,25 fois.',
    );
    expect(speechText('Défense ≥ 5, moral ≤ 3.')).toBe(
      'Défense au moins 5, moral au plus 3.',
    );
  });

  it('splitSpeech', () => {
    expect(splitSpeech('one two three', 7)).toEqual(['one two', 'three']);
  });

  it('long replies span several TTS requests', () => {
    const longSource = Array.from(
      { length: 20 },
      (_, index) => `Secteur ${index + 1}: ferrite +${index} %, cristal stable.`,
    ).join(' ');
    const longSpoken = speechText(longSource);
    expect(longSpoken.length).toBeGreaterThan(900);
    const speechParts = speechChunks(longSpoken, 850);
    expect(speechParts.length).toBeGreaterThanOrEqual(2);
    expect(speechParts.every((chunk) => chunk.length <= 850)).toBe(true);
    expect(speechParts.join(' ')).toBe(longSpoken);
  });

  it('mergeMp3 strips ID3 tags', async () => {
    const firstFrame = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 1, 2, 3]);
    const secondFrame = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 4, 5, 6]);
    const tagged = new Uint8Array(15 + secondFrame.length);
    tagged.set([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 5]);
    tagged.set([9, 8, 7, 6, 5], 10);
    tagged.set(secondFrame, 15);
    const mergedMp3 = new Uint8Array(
      await mergeMp3([firstFrame.buffer, tagged.buffer]).arrayBuffer(),
    );
    expect([...mergedMp3]).toEqual([...firstFrame, ...secondFrame]);
  });

  it('English mode does not French-normalize', () => {
    setActiveLang('en');
    const english = speechText('Xylos-9 et R&D +30 %.');
    expect(english).not.toContain('neuf');
    expect(english).not.toContain('recherche');
    expect(english).not.toContain('pour cent');
  });

  it('mergeWav produces correct WAV', async () => {
    setActiveLang('fr');
    const merged = mergeWav([wav(12000), wav(12000)]);
    const bytes = new Uint8Array(await merged.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const silenceBytes = Math.round(24000 * 0.12) * 2;
    const expectedData = 12000 * 2 * 2 + silenceBytes;
    expect(merged.type).toBe('audio/wav');
    expect(readAscii(bytes, 0, 4)).toBe('RIFF');
    expect(readAscii(bytes, 8, 4)).toBe('WAVE');
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(24000);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(expectedData);
    expect(view.getUint32(4, true)).toBe(36 + expectedData);
  });

  it('mergeWav rejects inconsistent sample rates', () => {
    expect(() => mergeWav([wav(100), wav(100, 16000)])).toThrow(/inconsistent WAV chunks/);
  });
});
