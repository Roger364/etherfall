/**
 * Captures the short French ASR fixture from the published page itself.
 *
 *   bun scripts/capture-asr-short.ts
 *   VOICE_PROOF_BASE=http://127.0.0.1:8788 bun scripts/capture-asr-short.ts
 *
 * The script starts a real game, pauses it, enables sound, injects the raw
 * game line through the app's own `aetherfall:aria-bark` event and saves the
 * exact `/api/tts` response body that the page plays. It also records the
 * normalized text produced by `speechText`, the served voice/provider and the
 * playback end state. The resulting MP3 is the short input to `prove-asr.py`;
 * it is not a direct API synthesis.
 *
 * Outputs: evidence/aria-asr-short.mp3, evidence/asr-short-capture.json,
 * evidence/asr-short-capture.log.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, type Browser, type Page } from 'playwright';
import { setActiveLang } from '../src/game/i18n';
import { speechText } from '../src/game/voice';
import { ASR_SHORT_SOURCE } from './voice-fixtures';

const ORIGIN = (
  process.env.VOICE_PROOF_BASE ||
  'https://therfall-colonie-xylos-9-r0zy7b.freebuff.site'
).replace(/\/$/, '');
const AUDIO = process.env.ASR_SHORT_AUDIO || 'evidence/aria-asr-short.mp3';
const REPORT = process.env.ASR_SHORT_REPORT || 'evidence/asr-short-capture.json';
const LOG = process.env.ASR_SHORT_LOG || 'evidence/asr-short-capture.log';

type CapturedTts = {
  at: number;
  url: string;
  q: string;
  charsHeader: number;
  provider: string;
  voice: string;
  contentType: string;
  bytes: number;
  body: Uint8Array;
};

const lines: string[] = [];
const consoleErrors: string[] = [];
const ttsFailures: string[] = [];
let browser: Browser | null = null;

function log(message: string) {
  const line = `[${new Date().toISOString()}] ${message}`;
  lines.push(line);
  console.log(line);
}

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

async function audioState(page: Page) {
  return page.evaluate(() => {
    const w = window as unknown as {
      __asrShort?: {
        ended: boolean;
        playing: boolean;
        error: string | null;
        maxTime: number;
        duration: number;
        speechSynthesisCalls: number;
      };
    };
    const el = document.querySelector('audio.aria-audio') as HTMLAudioElement | null;
    return {
      element: el
        ? {
            paused: el.paused,
            currentTime: el.currentTime,
            duration: el.duration,
            maxTime: w.__asrShort?.maxTime ?? 0,
            playback: el.dataset.playback,
            provider: el.dataset.provider,
            voice: el.dataset.voice,
            cache: el.dataset.cache,
            src: Boolean(el.getAttribute('src')),
          }
        : null,
      proof: w.__asrShort ?? null,
    };
  });
}

async function main() {
  setActiveLang('fr');
  const expected = speechText(ASR_SHORT_SOURCE);
  assert.match(expected, /Eau moins 0,6 par cycle/);
  assert.match(expected, /70,5 pour cent/);
  assert.match(expected, /50 ferrite/);
  assert.match(expected, /15 cristal/);

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: 'fr-FR',
  });
  await context.addInitScript(() => {
    localStorage.setItem('aetherfall.lang', 'fr');
    localStorage.setItem('aetherfall.aria.voice', '1');
    localStorage.removeItem('aetherfall.aria.voice.settings');
  });
  const page = await context.newPage();

  const captured: CapturedTts[] = [];
  const pendingBodies: Promise<void>[] = [];

  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));
  page.on('requestfailed', (request) => {
    if (request.url().includes('/api/tts')) {
      ttsFailures.push(`${request.url()} — ${request.failure()?.errorText || 'failed'}`);
    }
  });
  page.on('response', (response) => {
    if (!response.url().includes('/api/tts')) return;
    pendingBodies.push(
      (async () => {
        try {
          const body = new Uint8Array(await response.body());
          const url = new URL(response.url());
          captured.push({
            at: Date.now(),
            url: response.url(),
            q: url.searchParams.get('q') || '',
            charsHeader: Number(response.headers()['x-tts-chars'] || '0'),
            provider: response.headers()['x-tts-provider'] || '',
            voice: response.headers()['x-tts-voice'] || '',
            contentType: response.headers()['content-type'] || '',
            bytes: body.byteLength,
            body,
          });
        } catch (error) {
          ttsFailures.push(`body ${response.url()} — ${String(error)}`);
        }
      })(),
    );
  });

  await page.goto(`${ORIGIN}/`, { waitUntil: 'networkidle', timeout: 60_000 });
  log(`page loaded: ${ORIGIN}`);
  const buildPath = await page.evaluate(() => {
    const scripts = Array.from(document.querySelectorAll('script[src]')).map(
      (script) => (script as HTMLScriptElement).src,
    );
    return scripts.find((src) => /\/assets\/index-[^/]+\.js$/.test(src)) || null;
  });
  assert.ok(buildPath, 'no deployed index bundle in the page');
  const bundle = new Uint8Array(await (await fetch(buildPath)).arrayBuffer());
  const build = {
    path: new URL(buildPath).pathname,
    url: buildPath,
    bytes: bundle.byteLength,
    sha256: sha256(bundle),
  };
  log(`build ${build.path} (${build.bytes} B, sha256 ${build.sha256.slice(0, 12)}…)`);

  await page.getByRole('button', { name: /Lancer l/ }).click();
  await page.waitForSelector('.topbar', { timeout: 15_000 });
  await page.locator('button[title="Pause (espace)"]').click();
  await page.waitForTimeout(250);
  log('game started and paused');

  const sound = page.locator('button[title="Ambiance sonore"]');
  await sound.waitFor();
  if (!((await sound.getAttribute('class')) || '').includes('active')) {
    await sound.click();
    await page.waitForTimeout(250);
  }
  assert.ok(((await sound.getAttribute('class')) || '').includes('active'), 'sound is not on');
  log('HUD sound is on');

  await page.waitForSelector('audio.aria-audio', { state: 'attached', timeout: 15_000 });
  await page.evaluate(() => {
    const w = window as unknown as {
      __asrShort: {
        ended: boolean;
        playing: boolean;
        error: string | null;
        maxTime: number;
        duration: number;
        speechSynthesisCalls: number;
      };
    };
    w.__asrShort = {
      ended: false,
      playing: false,
      error: null,
      maxTime: 0,
      duration: 0,
      speechSynthesisCalls: 0,
    };
    if (window.speechSynthesis) {
      const original = window.speechSynthesis.speak.bind(window.speechSynthesis);
      window.speechSynthesis.speak = (utterance: SpeechSynthesisUtterance) => {
        w.__asrShort.speechSynthesisCalls += 1;
        original(utterance);
      };
    }
    const el = document.querySelector('audio.aria-audio') as HTMLAudioElement | null;
    if (!el) return;
    for (const name of ['playing', 'ended', 'error'] as const) {
      el.addEventListener(name, () => {
        if (name === 'playing') w.__asrShort.playing = true;
        if (name === 'ended') w.__asrShort.ended = true;
        if (name === 'error') w.__asrShort.error = 'audio error';
      });
    }
    el.addEventListener('timeupdate', () => {
      w.__asrShort.maxTime = Math.max(w.__asrShort.maxTime, el.currentTime);
      if (Number.isFinite(el.duration)) w.__asrShort.duration = el.duration;
    });
  });
  log('audio element instrumented');

  const startedAt = Date.now();
  await page.evaluate((detail) => {
    window.dispatchEvent(new CustomEvent('aetherfall:aria-bark', { detail }));
  }, ASR_SHORT_SOURCE);
  await page.waitForFunction(
    () => {
      const el = document.querySelector('audio.aria-audio') as HTMLAudioElement | null;
      const proof = (window as unknown as { __asrShort?: { playing: boolean } }).__asrShort;
      return Boolean(
        el && proof?.playing && !el.paused && el.currentTime > 0.2 && el.dataset.playback === 'playing',
      );
    },
    undefined,
    { timeout: 30_000 },
  );
  const startLatencyMs = Date.now() - startedAt;
  log(`short line playing after ${startLatencyMs} ms`);

  await page.waitForFunction(
    () => (window as unknown as { __asrShort?: { ended: boolean } }).__asrShort?.ended === true,
    undefined,
    { timeout: 30_000 },
  );
  await Promise.all(pendingBodies);

  const state = await audioState(page);
  const matches = captured
    .filter((clip) => clip.q === expected)
    .sort((a, b) => b.bytes - a.bytes);
  assert.ok(matches.length >= 1, 'no captured /api/tts response matched the normalized line');
  const clip = matches[0];

  await mkdir('evidence', { recursive: true });
  await writeFile(AUDIO, clip.body);
  const durationSeconds = probeDuration(AUDIO);

  assert.equal(clip.charsHeader, expected.length, 'X-TTS-Chars does not match the requested text');
  assert.equal(clip.provider, 'microsoft-edge-neural', `provider ${clip.provider}`);
  assert.equal(clip.voice, 'fr-FR-DeniseNeural', `voice ${clip.voice}`);
  assert.ok(clip.bytes > 10_000, `short clip is only ${clip.bytes} bytes`);
  assert.match(clip.contentType, /^audio\//, `content-type ${clip.contentType}`);
  assert.ok(
    durationSeconds !== null && durationSeconds > 4,
    `short clip lasts ${durationSeconds}s`,
  );
  assert.equal(state.proof?.ended, true, 'short line did not reach its end');
  assert.equal(state.proof?.error, null, 'short line hit an audio error');
  assert.equal(state.proof?.speechSynthesisCalls, 0, 'short line used browser speech synthesis');
  assert.equal(consoleErrors.length, 0, `console errors: ${consoleErrors.join(' | ')}`);
  assert.equal(ttsFailures.length, 0, `TTS failures: ${ttsFailures.join(' | ')}`);
  assert.ok(
    state.proof?.duration && Math.abs(state.proof.duration - (durationSeconds ?? 0)) < 0.25,
    'media clock duration does not match the MP3 duration',
  );

  const report = {
    phase: 'short ASR capture from the public page',
    capturedAt: new Date().toISOString(),
    origin: ORIGIN,
    browser: `${browser.version()} headless`,
    build,
    source: ASR_SHORT_SOURCE,
    expected,
    request: {
      q: clip.q,
      charsHeader: clip.charsHeader,
      provider: clip.provider,
      voice: clip.voice,
      contentType: clip.contentType,
      bytes: clip.bytes,
      sha256: sha256(clip.body),
      durationSeconds,
      file: AUDIO,
    },
    playback: {
      startLatencyMs,
      ended: state.proof?.ended,
      maxTimeSeconds: state.proof?.maxTime,
      durationSeconds: state.proof?.duration,
      provider: state.element?.provider,
      voice: state.element?.voice,
      cache: state.element?.cache,
      speechSynthesisCalls: state.proof?.speechSynthesisCalls,
    },
    ttsRequests: captured.map((entry) => ({
      at: entry.at,
      q: entry.q,
      charsHeader: entry.charsHeader,
      bytes: entry.bytes,
    })),
    checks: {
      capturedFromPage: true,
      normalizedTextExact: clip.q === expected,
      charsHeaderExact: clip.charsHeader === expected.length,
      edgeNeuralExact: clip.provider === 'microsoft-edge-neural' && clip.voice === 'fr-FR-DeniseNeural',
      audioNonEmpty: clip.bytes > 10_000,
      playbackEnded: state.proof?.ended === true,
      noBrowserFallback: state.proof?.speechSynthesisCalls === 0,
      consoleErrors: consoleErrors.length,
      ttsFailures: ttsFailures.length,
    },
    log: LOG,
  };
  await writeFile(REPORT, `${JSON.stringify(report, null, 2)}\n`);
  log(`saved ${AUDIO} (${clip.bytes} B, ${durationSeconds}s, sha256 ${report.request.sha256.slice(0, 12)}…)`);
  log(`report → ${REPORT}`);
}

try {
  await main();
  console.log('SHORT ASR CAPTURE OK');
} catch (error) {
  console.error('SHORT ASR CAPTURE FAILED:', error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await writeFile(LOG, `${lines.join('\n')}\n`);
}
