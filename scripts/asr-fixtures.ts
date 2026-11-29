/**
 * Builds the expected texts for the ASR proof and synthesizes the isolated
 * unit/lexicon diagnostics through the deployed TTS API.
 *
 *   bun scripts/asr-fixtures.ts
 *
 * Outputs: evidence/asr-fixtures.json, evidence/aria-asr-units.mp3 and
 * evidence/aria-asr-lexicon.mp3.
 * The long text is the same fixture used by prove-browser; the short text is
 * the line captured from the page by capture-asr-short.ts.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { setActiveLang } from '../src/game/i18n';
import { speechChunks, speechText } from '../src/game/voice';
import { ASR_SHORT_SOURCE, LEXICON_SOURCE, LONG_SOURCE } from './voice-fixtures';

const ORIGIN = (
  process.env.VOICE_PROOF_BASE ||
  'https://therfall-colonie-xylos-9-r0zy7b.freebuff.site'
).replace(/\/$/, '');
const UNIT_SOURCE = 'Ferrite. Cristal. Énergie. Ferrite et cristal.';
const UNIT_AUDIO = 'evidence/aria-asr-units.mp3';
const LEXICON_AUDIO = 'evidence/aria-asr-lexicon.mp3';

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

async function synthesizeProbe(text: string, file: string) {
  const url = new URL('/api/tts', ORIGIN);
  url.searchParams.set('voice', 'fr-FR-DeniseNeural');
  url.searchParams.set('rate', '1.00');
  url.searchParams.set('q', text);
  const response = await fetch(url);
  const bytes = new Uint8Array(await response.arrayBuffer());
  assert.equal(response.status, 200, `probe HTTP ${response.status}`);
  assert.match(response.headers.get('content-type') || '', /^audio\//);
  assert.equal(
    Number(response.headers.get('x-tts-chars') || '0'),
    text.length,
    'probe X-TTS-Chars mismatch',
  );
  assert.ok(bytes.byteLength > 5_000, `probe is ${bytes.byteLength} bytes`);
  await writeFile(file, bytes);
  return {
    audio: file,
    provider: response.headers.get('x-tts-provider') || '',
    voice: response.headers.get('x-tts-voice') || '',
    charsHeader: Number(response.headers.get('x-tts-chars') || '0'),
    bytes: bytes.byteLength,
    sha256: sha256(bytes),
  };
}

async function main() {
  setActiveLang('fr');
  const shortExpected = speechText(ASR_SHORT_SOURCE);
  const longExpected = speechText(LONG_SOURCE);
  const chunks = speechChunks(longExpected, 850);
  assert.ok(chunks.length >= 2, `long text made only ${chunks.length} chunk(s)`);
  assert.equal(chunks.join(' '), longExpected, 'long chunks do not reproduce the normalized text');
  assert.ok(longExpected.length > 1000, `long text is only ${longExpected.length} chars`);

  let browserProof: {
    capturedAt?: string;
    origin?: string;
    build?: unknown;
    longReply?: {
      chunkDurations?: number[];
      requests?: Array<{ durationSeconds?: number }>;
    };
  } = {};
  try {
    browserProof = JSON.parse(await readFile('evidence/browser-voice-proof.json', 'utf8'));
  } catch {
    // The ASR fixtures can still be built; the boundary defaults to the known
    // duration of the first merged chunk.
  }
  const chunkDurations =
    browserProof.longReply?.chunkDurations ??
    browserProof.longReply?.requests?.map((request) => request.durationSeconds ?? 0) ??
    [];
  const boundaryApproxSeconds = chunkDurations[0] || 58.44;

  const unitExpected = speechText(UNIT_SOURCE).replace(/\s+/g, ' ').trim();
  const unit = await synthesizeProbe(unitExpected, UNIT_AUDIO);

  const lexiconExpected = speechText(LEXICON_SOURCE).replace(/\s+/g, ' ').trim();
  for (const term of [
    'Xylos neuf',
    'Étherfall',
    'intelligence artificielle',
    'Défense au moins 5',
    'moral au plus 3',
    'plus ou moins 2',
    'fois 1,25',
    'plus 12 unités d’énergie',
    'recherche et développement',
    '50 ferrite',
    '15 cristal',
    'moins 0,6 par cycle',
    '70,5 pour cent',
  ]) {
    assert.ok(lexiconExpected.includes(term), `lexicon normalization lost "${term}"`);
  }
  const lexicon = await synthesizeProbe(lexiconExpected, LEXICON_AUDIO);

  const fixtures = {
    generatedAt: new Date().toISOString(),
    origin: ORIGIN,
    build: browserProof.build ?? null,
    browserProofCapturedAt: browserProof.capturedAt ?? null,
    short: {
      source: ASR_SHORT_SOURCE,
      expected: shortExpected,
      audio: 'evidence/aria-asr-short.mp3',
      capture: 'evidence/asr-short-capture.json',
    },
    long: {
      source: LONG_SOURCE,
      expected: longExpected,
      audio: 'evidence/aria-browser-long-merged.mp3',
      chunks,
      chunkDurations,
      boundaryApproxSeconds,
      browserProof: 'evidence/browser-voice-proof.json',
    },
    unitProbe: {
      source: UNIT_SOURCE,
      expected: unitExpected,
      ...unit,
    },
    lexiconProbe: {
      source: LEXICON_SOURCE,
      expected: lexiconExpected,
      ...lexicon,
    },
  };

  await writeFile('evidence/asr-fixtures.json', `${JSON.stringify(fixtures, null, 2)}\n`);
  console.log(`short: ${shortExpected.length} chars — ${shortExpected}`);
  console.log(`long: ${longExpected.length} chars, chunks ${chunks.map((chunk) => chunk.length).join('+')}, boundary ${boundaryApproxSeconds}s`);
  console.log(`unit probe: ${unitExpected} (${unit.bytes} B)`);
  console.log(`lexicon probe: ${lexiconExpected.length} chars (${lexicon.bytes} B)`);
  console.log(`fixtures → evidence/asr-fixtures.json`);
}

try {
  await main();
  console.log('ASR FIXTURES OK');
} catch (error) {
  console.error('ASR FIXTURES FAILED:', error);
  process.exitCode = 1;
}
