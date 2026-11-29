/**
 * Automated voice proof, run against a deployed build and its live TTS API.
 *
 *   bun scripts/prove-voice.ts
 *   VOICE_PROOF_BASE=http://127.0.0.1:8788 bun scripts/prove-voice.ts
 *
 * It verifies the provider, the exact neural voice, the fr-* locale, the
 * absence of text truncation (X-TTS-Chars), audio bytes and duration, then
 * renders a short A/B set of French voices and a merged long reply. The
 * report is written to evidence/voice-automation-proof.json; samples land in
 * evidence/voice-ab/ and evidence/.
 *
 * No account or key is involved. Requirements: bun and ffprobe on PATH.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setActiveLang } from '../src/game/i18n';
import { mergeMp3, speechChunks, speechText } from '../src/game/voice';
import { AB_SOURCE, LONG_SOURCE, RICH_SOURCE } from './voice-fixtures';

const ORIGIN = (
  process.env.VOICE_PROOF_BASE ||
  'https://therfall-colonie-xylos-9-r0zy7b.freebuff.site'
).replace(/\/$/, '');
const REPORT = process.env.VOICE_PROOF_OUT || 'evidence/voice-automation-proof.json';
const AB_DIR = 'evidence/voice-ab';
const DEFAULT_VOICE = 'fr-FR-DeniseNeural';
const AB_VOICES = [
  'fr-FR-DeniseNeural',
  'fr-FR-VivienneMultilingualNeural',
  'fr-FR-EloiseNeural',
  'fr-FR-HenriNeural',
  'fr-FR-RemyMultilingualNeural',
  'fr-BE-CharlineNeural',
];

setActiveLang('fr');
const RICH_TEXT = speechText(RICH_SOURCE);
const LONG_TEXT = speechText(LONG_SOURCE);
const AB_TEXT = speechText(AB_SOURCE);

type TtsMetric = {
  label: string;
  requestedVoice: string;
  voice: string;
  provider: string;
  servedVoice: string;
  lang: string;
  chars: number;
  charsHeader: number;
  bytes: number;
  latencyMs: number;
  contentType: string;
  durationSeconds: number | null;
  sha256: string;
  file: string;
  exactVoice: boolean;
};

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function probeDuration(file: string): number | null {
  const probe = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file],
    { encoding: 'utf8' },
  );
  if (probe.status !== 0) return null;
  const value = Number(probe.stdout.trim());
  return Number.isFinite(value) ? Math.round(value * 1000) / 1000 : null;
}

async function tts(
  label: string,
  text: string,
  voice: string,
  file: string,
): Promise<TtsMetric> {
  const url = new URL('/api/tts', ORIGIN);
  url.searchParams.set('voice', voice);
  url.searchParams.set('rate', '1.00');
  url.searchParams.set('q', text);

  const started = performance.now();
  const response = await fetch(url);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const latencyMs = Math.round(performance.now() - started);
  const contentType = (response.headers.get('content-type') || '').split(';')[0];
  const provider = response.headers.get('x-tts-provider') || '';
  const servedVoice = response.headers.get('x-tts-voice') || '';
  const lang = response.headers.get('x-tts-lang') || '';
  const charsHeader = Number(response.headers.get('x-tts-chars') || '0');

  assert.equal(
    response.status,
    200,
    `${label}: HTTP ${response.status} — ${new TextDecoder().decode(bytes).slice(0, 160)}`,
  );
  assert.match(contentType, /^audio\//, `${label}: content-type ${contentType}`);
  assert.ok(bytes.byteLength > 1000, `${label}: ${bytes.byteLength} bytes`);
  // This is the truncation gate: the Worker reports how many characters it
  // received, so a short clip cannot pass as a complete answer.
  assert.equal(charsHeader, text.length, `${label}: X-TTS-Chars ${charsHeader}/${text.length}`);

  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, bytes);
  const durationSeconds = probeDuration(file);

  return {
    label,
    requestedVoice: voice,
    voice,
    provider,
    servedVoice,
    lang,
    chars: text.length,
    charsHeader,
    bytes: bytes.byteLength,
    latencyMs,
    contentType,
    durationSeconds,
    sha256: sha256(bytes),
    file,
    exactVoice: servedVoice === voice,
  };
}

async function deployedBuild() {
  const page = await fetch(`${ORIGIN}/`);
  assert.equal(page.status, 200, `page HTTP ${page.status}`);
  const html = await page.text();
  const match = html.match(/assets\/index-[A-Za-z0-9_-]+\.js/);
  assert.ok(match, 'no assets/index-*.js bundle in the deployed page');
  const bundleUrl = new URL(match[0], ORIGIN);
  const bundle = new Uint8Array(await (await fetch(bundleUrl)).arrayBuffer());
  assert.ok(bundle.byteLength > 100_000, `bundle is only ${bundle.byteLength} bytes`);
  return {
    path: match[0],
    url: bundleUrl.toString(),
    bytes: bundle.byteLength,
    sha256: sha256(bundle),
  };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

async function main() {
  console.log(`voice proof against ${ORIGIN}`);
  const build = await deployedBuild();

  for (const term of [
    'ferrite',
    'cristal',
    'biomasse',
    'colons',
    'recherche et développement',
    'pour cent',
    'moins 3 énergie',
    "42 unités d'énergie",
  ]) {
    assert.ok(RICH_TEXT.includes(term), `normalized text lost "${term}"`);
  }

  const rich = await tts(
    'default-rich',
    RICH_TEXT,
    DEFAULT_VOICE,
    'evidence/aria-edge-automated-rich.mp3',
  );
  assert.equal(rich.provider, 'microsoft-edge-neural', `provider ${rich.provider}`);
  assert.equal(rich.servedVoice, DEFAULT_VOICE, `served voice ${rich.servedVoice}`);
  assert.equal(rich.lang, 'fr-FR', `locale ${rich.lang}`);
  assert.ok(rich.bytes > 100_000, `rich clip is only ${rich.bytes} bytes`);
  assert.ok(
    rich.durationSeconds !== null && rich.durationSeconds > 15,
    `rich clip lasts ${rich.durationSeconds}s`,
  );

  const ab = [];
  for (const [index, voice] of AB_VOICES.entries()) {
    const short = voice.split('-')[2].replace('MultilingualNeural', '').replace('Neural', '');
    const metric = await tts(
      voice,
      AB_TEXT,
      voice,
      join(AB_DIR, `${String(index + 1).padStart(2, '0')}-${short.toLowerCase()}.mp3`),
    );
    assert.ok(metric.lang.startsWith('fr'), `${voice}: locale ${metric.lang}`);
    assert.equal(metric.provider, 'microsoft-edge-neural', `${voice}: provider ${metric.provider}`);
    assert.ok(
      metric.exactVoice,
      `${voice}: Edge served ${metric.servedVoice} instead of the requested voice`,
    );
    assert.ok(
      metric.durationSeconds !== null && metric.durationSeconds > 3,
      `${voice}: clip lasts ${metric.durationSeconds}s`,
    );
    ab.push(metric);
  }
  const ranking = [...ab].sort((a, b) => a.latencyMs - b.latencyMs);

  const chunks = speechChunks(LONG_TEXT, 850);
  assert.ok(chunks.length >= 2, `long reply produced ${chunks.length} chunk(s)`);
  assert.ok(chunks.every((chunk) => chunk.length <= 850), 'a chunk exceeds the Worker limit');
  assert.equal(chunks.join(' '), LONG_TEXT, 'long chunks do not reproduce the normalized text');

  const temp = await mkdtemp(join(tmpdir(), 'aetherfall-voice-'));
  let longReply: Record<string, unknown>;
  try {
    const metrics: TtsMetric[] = [];
    const bodies: Uint8Array[] = [];
    for (const [index, chunk] of chunks.entries()) {
      const metric = await tts(
        `long-${index + 1}`,
        chunk,
        DEFAULT_VOICE,
        join(temp, `chunk-${index + 1}.mp3`),
      );
      assert.equal(metric.provider, 'microsoft-edge-neural', `long chunk ${index + 1} provider`);
      metrics.push(metric);
      bodies.push(new Uint8Array(await readFile(metric.file)));
    }

    const merged = mergeMp3(
      bodies.map((body) => body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength)),
    );
    const mergedBytes = new Uint8Array(await merged.arrayBuffer());
    const mergedPath = 'evidence/aria-edge-long-merged.mp3';
    await writeFile(mergedPath, mergedBytes);
    const mergedDuration = probeDuration(mergedPath);
    const chunkDuration = metrics.reduce((sum, metric) => sum + (metric.durationSeconds ?? 0), 0);

    assert.ok(mergedBytes.byteLength > 500_000, `merged clip is ${mergedBytes.byteLength} bytes`);
    assert.ok(
      mergedDuration !== null && mergedDuration > 20,
      `merged clip lasts ${mergedDuration}s`,
    );
    assert.ok(
      mergedDuration !== null && Math.abs(mergedDuration - chunkDuration) < 2,
      `merged ${mergedDuration}s vs chunks ${chunkDuration}s`,
    );

    longReply = {
      textChars: LONG_TEXT.length,
      chunkCount: chunks.length,
      chunkChars: chunks.map((chunk) => chunk.length),
      chunks: metrics,
      merged: {
        file: mergedPath,
        bytes: mergedBytes.byteLength,
        durationSeconds: mergedDuration,
        sha256: sha256(mergedBytes),
      },
    };
  } finally {
    await rm(temp, { recursive: true, force: true });
  }

  const report = {
    phase: 'automated voice proof',
    capturedAt: new Date().toISOString(),
    origin: ORIGIN,
    build,
    defaultVoice: {
      voice: DEFAULT_VOICE,
      locale: 'fr-FR',
      text: RICH_TEXT,
      ...rich,
    },
    ab: {
      sampleText: AB_TEXT,
      rankingByLatency: ranking.map((metric) => ({
        voice: metric.voice,
        latencyMs: metric.latencyMs,
        durationSeconds: metric.durationSeconds,
      })),
      medianLatencyMs: median(ab.map((metric) => metric.latencyMs)),
      voices: ab,
    },
    longReply,
    checks: {
      deployedBuildReachable: true,
      providerEdgeNeural: true,
      defaultVoiceExact: true,
      frenchLocale: true,
      noTextTruncation: true,
      audioNonEmpty: true,
      longReplyMerged: true,
      abVoicesTested: ab.length,
      abAllExactFrenchVoices: ab.every(
        (metric) => metric.exactVoice && metric.lang.startsWith('fr'),
      ),
    },
    limits: [
      'No human listening or speech-to-text judgment: the proof measures provider, voice, locale, text coverage, bytes and duration, not pronunciation quality.',
      'The long-reply merge is validated by MP3 frame concatenation and ffprobe duration; the in-browser playback path is covered by unit tests, not re-clicked in this script.',
      'The long reply is proof text, not a live LLM answer: Pollinations remains rate-limited on the shared Worker egress IP.',
      'MP3 samples are fresh syntheses from the deployed API; Edge varies slightly between renders, so byte counts and durations are indicative.',
    ],
  };

  await mkdir(dirname(REPORT), { recursive: true });
  await writeFile(REPORT, `${JSON.stringify(report, null, 2)}\n`);

  console.log(`build ${build.path} (${build.bytes} B, sha256 ${build.sha256.slice(0, 12)}…)`);
  console.log(
    `default ${rich.provider} ${rich.servedVoice} ${rich.lang}: ${rich.bytes} B, ${rich.durationSeconds}s, ${rich.latencyMs} ms`,
  );
  console.log(
    `long reply ${chunks.length} chunks → ${String((longReply as { merged: { bytes: number } }).merged.bytes)} B merged`,
  );
  console.log(
    `A/B ${ab.length} voices, median ${median(ab.map((metric) => metric.latencyMs))} ms — fastest ${ranking[0].voice} ${ranking[0].latencyMs} ms`,
  );
  console.log(`report → ${REPORT}`);
}

try {
  await main();
  console.log('VOICE PROOF OK');
} catch (error) {
  console.error('VOICE PROOF FAILED:', error);
  process.exitCode = 1;
}
