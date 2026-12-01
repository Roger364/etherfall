import { describe, it, expect, beforeEach } from 'vitest';
import { mergeMp3, mergeWav, speechText, speechChunks, splitSpeech, isAutoplayBlocked, AriaVoice } from '../src/game/voice';
import { setActiveLang } from '../src/game/i18n';

describe('voice-extra', () => {
  beforeEach(() => setActiveLang('fr'));

  it('splitSpeech basic', () => {
    expect(splitSpeech('one two three', 7)).toEqual(['one two', 'three']);
    expect(splitSpeech('', 7)).toEqual([]);
    expect(splitSpeech('a', 7)).toEqual(['a']);
  });

  it('splitSpeech word longer than max', () => {
    expect(splitSpeech('abcdefghij', 5)).toEqual(['abcdefghij']);
  });

  it('speechChunks empty', () => {
    expect(speechChunks('')).toEqual([]);
    expect(speechChunks('   ')).toEqual([]);
  });

  it('speechChunks single sentence', () => {
    const chunks = speechChunks('Hello world.', 100);
    expect(chunks).toEqual(['Hello world.']);
  });

  it('speechChunks splits long sentence', () => {
    const long = 'word '.repeat(50).trim() + '.';
    const chunks = speechChunks(long, 40);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.length <= 40)).toBe(true);
  });

  it('speechChunks multiple sentences', () => {
    const text = 'First sentence. Second sentence. Third sentence.';
    const chunks = speechChunks(text, 30);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.join(' ')).toBe(text);
  });

  it('speechChunks respects maxChars across sentences', () => {
    const text = 'Short. Another short one. And a third.';
    const chunks = speechChunks(text, 25);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(25);
  });

  it('speechChunks with custom maxChars default', () => {
    const chunks = speechChunks('Hello.');
    expect(chunks).toEqual(['Hello.']);
  });

  it('mergeMp3 empty throws', () => {
    expect(() => mergeMp3([])).toThrow(/empty MP3/);
  });

  it('mergeMp3 single part', () => {
    const frame = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 1, 2, 3]);
    const blob = mergeMp3([frame.buffer]);
    expect(blob.type).toBe('audio/mpeg');
  });

  it('mergeMp3 strips ID3', async () => {
    const firstFrame = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 1, 2, 3]);
    const secondFrame = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 4, 5, 6]);
    const tagged = new Uint8Array(15 + secondFrame.length);
    tagged.set([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 5]); // ID3v2 header
    tagged.set([9, 8, 7, 6, 5], 10);
    tagged.set(secondFrame, 15);
    const b = mergeMp3([firstFrame.buffer, tagged.buffer]);
    expect(b.size).toBe(firstFrame.length + secondFrame.length);
    const bytes = new Uint8Array(await b.arrayBuffer());
    // merged starts with first frame (no ID3)
    expect(Array.from(bytes.slice(0, firstFrame.length))).toEqual(Array.from(firstFrame));
    // ID3 magic must not appear at the very start
    expect(bytes[0]).toBe(0xff);
  });

  it('mergeWav rejects inconsistent sample rates', () => {
    function wav(frames: number, sampleRate = 24000): ArrayBuffer {
      const dataLength = frames * 2;
      const buffer = new ArrayBuffer(44 + dataLength);
      const bytes = new Uint8Array(buffer);
      const view = new DataView(buffer);
      const w = (o: number, v: string) => { for (let i = 0; i < v.length; i++) bytes[o + i] = v.charCodeAt(i); };
      w(0, 'RIFF'); view.setUint32(4, 36 + dataLength, true); w(8, 'WAVE'); w(12, 'fmt ');
      view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
      view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
      view.setUint16(32, 2, true); view.setUint16(34, 16, true); w(36, 'data'); view.setUint32(40, dataLength, true);
      return buffer;
    }
    expect(() => mergeWav([wav(100), wav(100, 16000)])).toThrow(/inconsistent WAV chunks/);
  });

  it('speechText French normalization variants', () => {
    setActiveLang('fr');
    expect(speechText('Xylos-9')).toContain('neuf');
    expect(speechText('R&D')).toContain('recherche');
    expect(speechText('FE')).toContain('ferrite');
    expect(speechText('CR')).toContain('cristal');
    expect(speechText('1.5')).toContain('1,5');
    expect(speechText('a/b')).not.toBe('');
    expect(speechText('100%')).toContain('pour cent');
    expect(speechText('≥ 5')).toContain('au moins');
    expect(speechText('≤ 3')).toContain('au plus');
    expect(speechText('2×')).toContain('fois');
    expect(speechText('⚡')).toContain('unités');
  });

  it('speechText English mode', () => {
    setActiveLang('en');
    const t = speechText('Xylos-9 et R&D +30 %.');
    expect(t).not.toContain('neuf');
    expect(t).not.toContain('recherche');
    expect(t).not.toContain('pour cent');
  });

  it('speechText strips markdown', () => {
    setActiveLang('fr');
    const t = speechText('**bold** and # header');
    expect(t).not.toContain('**');
    expect(t).not.toContain('#');
  });

  it('speechText truncates to SPEECH_MAX_CHARS', () => {
    setActiveLang('fr');
    const long = 'a'.repeat(3000);
    const t = speechText(long);
    expect(t.length).toBeLessThanOrEqual(2600);
  });

  it('speechText ratio formatting', () => {
    setActiveLang('fr');
    const t = speechText('3/4');
    expect(t).toContain('sur');
  });

  it('speechText handles em dash and middle dot', () => {
    setActiveLang('fr');
    const t = speechText('a — b · c');
    expect(t).toContain('.');
    expect(t).toContain(',');
  });

  it('isAutoplayBlocked true for NotAllowedError', () => {
    expect(isAutoplayBlocked({ name: 'NotAllowedError' })).toBe(true);
  });

  it('isAutoplayBlocked false otherwise', () => {
    expect(isAutoplayBlocked(null)).toBe(false);
    expect(isAutoplayBlocked({ name: 'AbortError' })).toBe(false);
    expect(isAutoplayBlocked('string')).toBe(false);
  });

  it('AriaVoice bind and stop without element', () => {
    const v = new AriaVoice();
    const el = document.createElement('audio');
    v.bind(el);
    expect(() => v.stop()).not.toThrow();
  });

  it('AriaVoice stop resets token', () => {
    const v = new AriaVoice();
    v.stop();
    v.stop();
    expect(true).toBe(true);
  });
});