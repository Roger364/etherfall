/**
 * Focused tests for the pure parts of ARIA's voice pipeline.
 *
 * Run with: bun run test:voice
 * These tests do not touch the network or the live Kokoro service.
 */
import assert from 'node:assert/strict';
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

setActiveLang('fr');
assert.equal(
  speechText('Xylos-9 et ÆTHERFALL. R&D +30 %, énergie +12⚡.'),
  'Xylos neuf et Étherfall. recherche et développement plus 30 pour cent, énergie plus 12 unités d’énergie.',
);
assert.equal(
  speechText('Sol 1, cycle 1/12 : 4/4 colons, moral 70 %, R&D. 50 FE · 15 CR, −3 énergie. Eau (−0.6/cycle).'),
  'Sol 1, cycle 1 sur 12: 4 sur 4 colons, moral 70 pour cent, recherche et développement. 50 ferrite, 15 cristal, moins 3 énergie. Eau (moins 0,6 par cycle).',
);
assert.equal(
  speechText('Eau −0.6/cycle, moral 70.5 %, rendement 1.25×.'),
  'Eau moins 0,6 par cycle, moral 70,5 pour cent, rendement 1,25 fois.',
);
assert.equal(
  speechText('Défense ≥ 5, moral ≤ 3.'),
  'Défense au moins 5, moral au plus 3.',
);

assert.deepEqual(splitSpeech('one two three', 7), ['one two', 'three']);

// A long reply must reach the voice whole: the LLM may produce 1200
// characters, and the old 900-character slice cut the end of the sentence.
const longSource = Array.from(
  { length: 20 },
  (_, index) => `Secteur ${index + 1}: ferrite +${index} %, cristal stable.`,
).join(' ');
const longSpoken = speechText(longSource);
assert.ok(longSpoken.length > 900, `long speech was truncated to ${longSpoken.length}`);
const speechParts = speechChunks(longSpoken, 850);
assert.ok(speechParts.length >= 2, 'a long reply must span several TTS requests');
assert.ok(speechParts.every((chunk) => chunk.length <= 850), 'every chunk must fit the Worker limit');
assert.equal(speechParts.join(' '), longSpoken, 'chunks must reproduce the spoken text exactly');

// MP3 frames are concatenated; a second request's ID3 tag must not end up in
// the middle of the merged stream.
const firstFrame = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 1, 2, 3]);
const secondFrame = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 4, 5, 6]);
const tagged = new Uint8Array(15 + secondFrame.length);
tagged.set([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 5]);
tagged.set([9, 8, 7, 6, 5], 10);
tagged.set(secondFrame, 15);
const mergedMp3 = new Uint8Array(
  await mergeMp3([firstFrame.buffer, tagged.buffer]).arrayBuffer(),
);
assert.deepEqual([...mergedMp3], [...firstFrame, ...secondFrame]);

setActiveLang('en');
const english = speechText('Xylos-9 et R&D +30 %.');
assert.ok(!english.includes('neuf'));
assert.ok(!english.includes('recherche'));
assert.ok(!english.includes('pour cent'));

const merged = mergeWav([wav(12000), wav(12000)]);
const bytes = new Uint8Array(await merged.arrayBuffer());
const view = new DataView(bytes.buffer);
const silenceBytes = Math.round(24000 * 0.12) * 2;
const expectedData = 12000 * 2 * 2 + silenceBytes;
assert.equal(merged.type, 'audio/wav');
assert.equal(readAscii(bytes, 0, 4), 'RIFF');
assert.equal(readAscii(bytes, 8, 4), 'WAVE');
assert.equal(view.getUint16(22, true), 1);
assert.equal(view.getUint32(24, true), 24000);
assert.equal(view.getUint16(34, true), 16);
assert.equal(view.getUint32(40, true), expectedData);
assert.equal(view.getUint32(4, true), 36 + expectedData);

assert.throws(
  () => mergeWav([wav(100), wav(100, 16000)]),
  /inconsistent WAV chunks/,
);

setActiveLang('fr');
console.log('voice tests OK — lexicon, splitting, long replies, MP3/WAV merge');
