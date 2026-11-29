/**
 * Browser proof, driven against the published site with Playwright.
 *
 *   bun scripts/prove-browser.ts
 *   VOICE_PROOF_BASE=http://127.0.0.1:8788 bun scripts/prove-browser.ts
 *
 * It starts a real game, pauses it, plays an ARIA line through the hidden
 * <audio> element, mutes the HUD sound switch and measures how long the line
 * takes to stop, restores the sound and checks that a new line plays, then
 * injects the ~1 100-character fixture and waits for the merged clip to reach
 * its end. The chunk responses are captured from the network, probed with
 * ffprobe and merged locally to compare durations.
 *
 * Outputs: evidence/browser-voice-proof.json, evidence/browser-voice-proof.log,
 * evidence/aria-browser-long-merged.mp3.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';
import { setActiveLang } from '../src/game/i18n';
import { mergeMp3, speechChunks, speechText } from '../src/game/voice';
import { LONG_SOURCE, RESUME_LINE, SHORT_LINE } from './voice-fixtures';

const ORIGIN = (
  process.env.VOICE_PROOF_BASE ||
  'https://therfall-colonie-xylos-9-r0zy7b.freebuff.site'
).replace(/\/$/, '');
const REPORT = process.env.BROWSER_PROOF_OUT || 'evidence/browser-voice-proof.json';
const LOG = process.env.BROWSER_PROOF_LOG || 'evidence/browser-voice-proof.log';
const LONG_MERGED = 'evidence/aria-browser-long-merged.mp3';

type CapturedTts = {
  at: number;
  url: string;
  q: string;
  charsHeader: number;
  bytes: number;
  contentType: string;
  body: Uint8Array;
};

const lines: string[] = [];
const consoleErrors: string[] = [];
const ttsFailures: string[] = [];
let browser: Browser | null = null;
let activePage: Page | null = null;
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
      __ariaProof?: {
        speechSynthesisCalls: number;
        audio: {
          events: unknown[];
          samples: unknown[];
          maxTime: number;
          duration: number;
          ended: boolean;
        };
      };
    };
    const el = document.querySelector('audio.aria-audio') as HTMLAudioElement | null;
    const proof = w.__ariaProof;
    return {
      audio: el
        ? {
            paused: el.paused,
            currentTime: el.currentTime,
            duration: el.duration,
            playback: el.dataset.playback,
            provider: el.dataset.provider,
            voice: el.dataset.voice,
            cache: el.dataset.cache,
            src: Boolean(el.getAttribute('src')),
          }
        : null,
      proof: proof
        ? {
            events: proof.audio.events,
            samples: proof.audio.samples,
            maxTime: proof.audio.maxTime,
            duration: proof.audio.duration,
            ended: proof.audio.ended,
          }
        : null,
      speechSynthesisCalls: proof?.speechSynthesisCalls ?? 0,
      status: (document.querySelector('.aria-state')?.textContent || '').trim(),
      body: (document.body.innerText || '').slice(0, 500),
    };
  });
}

async function waitPlaying(page: Page, timeout = 25_000) {
  await page.waitForFunction(
    () => {
      const el = document.querySelector('audio.aria-audio') as HTMLAudioElement | null;
      return Boolean(
        el && !el.paused && el.currentTime > 0.25 && el.dataset.playback === 'playing',
      );
    },
    undefined,
    { timeout },
  );
  return audioState(page);
}

async function bark(page: Page, text: string) {
  await page.evaluate((detail) => {
    window.dispatchEvent(new CustomEvent('aetherfall:aria-bark', { detail }));
  }, text);
}

async function resetAudio(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __ariaProof?: { audio?: { reset?: () => void } } };
    w.__ariaProof?.audio?.reset?.();
  });
}

async function run() {
  setActiveLang('fr');
  const longText = speechText(LONG_SOURCE);
  const expectedChunks = speechChunks(longText, 850);
  assert.ok(expectedChunks.length >= 2, `long text made only ${expectedChunks.length} chunk(s)`);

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
  activePage = page;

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
            bytes: body.byteLength,
            contentType: response.headers()['content-type'] || '',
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

  await page.evaluate(() => {
    const w = window as unknown as {
      __ariaProof: {
        speechSynthesisCalls: number;
        audio: {
          events: unknown[];
          samples: unknown[];
          maxTime: number;
          duration: number;
          ended: boolean;
          reset: () => void;
        };
      };
    };
    w.__ariaProof = {
      speechSynthesisCalls: 0,
      audio: {
        events: [],
        samples: [],
        maxTime: 0,
        duration: 0,
        ended: false,
        reset() {
          this.events = [];
          this.samples = [];
          this.maxTime = 0;
          this.duration = 0;
          this.ended = false;
        },
      },
    };
    if (window.speechSynthesis) {
      const original = window.speechSynthesis.speak.bind(window.speechSynthesis);
      window.speechSynthesis.speak = (utterance: SpeechSynthesisUtterance) => {
        w.__ariaProof.speechSynthesisCalls += 1;
        original(utterance);
      };
    }
    const el = document.querySelector('audio.aria-audio') as HTMLAudioElement | null;
    if (!el) return;
    const snapshot = (name: string) => {
      const proof = w.__ariaProof.audio;
      proof.events.push({
        name,
        at: Math.round(performance.now()),
        currentTime: el.currentTime,
        duration: el.duration,
        paused: el.paused,
        playback: el.dataset.playback,
        provider: el.dataset.provider,
        voice: el.dataset.voice,
        src: Boolean(el.getAttribute('src')),
      });
      if (Number.isFinite(el.duration)) proof.duration = el.duration;
    };
    for (const name of ['loadedmetadata', 'playing', 'pause', 'ended', 'emptied', 'error']) {
      el.addEventListener(name, () => {
        if (name === 'ended') w.__ariaProof.audio.ended = true;
        snapshot(name);
      });
    }
    let lastSample = 0;
    el.addEventListener('timeupdate', () => {
      const proof = w.__ariaProof.audio;
      proof.maxTime = Math.max(proof.maxTime, el.currentTime);
      if (Number.isFinite(el.duration)) proof.duration = el.duration;
      const now = performance.now();
      if (now - lastSample > 450) {
        lastSample = now;
        proof.samples.push({
          at: Math.round(now),
          currentTime: el.currentTime,
          duration: el.duration,
          paused: el.paused,
          playback: el.dataset.playback,
        });
      }
    });
  });
  log('audio element instrumented');

  const firstStartedAt = Date.now();
  await bark(page, SHORT_LINE);
  const first = await waitPlaying(page);
  const firstStartLatencyMs = Date.now() - firstStartedAt;
  assert.equal(first.audio?.paused, false, 'first ARIA line did not play');
  assert.ok((first.audio?.currentTime || 0) > 0.25, 'first ARIA line has no audio clock');
  log(
    `first line playing: ${first.audio?.provider} ${first.audio?.voice}, ${first.audio?.duration}s, t=${first.audio?.currentTime.toFixed(2)}s`,
  );

  const stopWatch = page.evaluate(
    () =>
      new Promise<number | null>((resolve) => {
        const el = document.querySelector('audio.aria-audio') as HTMLAudioElement | null;
        if (!el) {
          resolve(null);
          return;
        }
        const started = performance.now();
        const check = () => {
          if (el.paused || !el.getAttribute('src')) {
            resolve(Math.round(performance.now() - started));
            return true;
          }
          return false;
        };
        if (check()) return;
        const timer = setInterval(() => {
          if (check()) clearInterval(timer);
        }, 10);
        setTimeout(() => {
          clearInterval(timer);
          resolve(null);
        }, 3000);
      }),
  );
  await page.waitForTimeout(50);
  await sound.click();
  const stopLatencyMs = await stopWatch;
  const stopped = await audioState(page);
  await page.waitForFunction(
    () => {
      const button = document.querySelector('button[title="Ambiance sonore"]');
      return Boolean(button && !button.className.includes('active'));
    },
    undefined,
    { timeout: 2000 },
  );
  assert.ok(stopLatencyMs !== null, 'the mute click did not stop the audio clock');
  assert.ok(stopLatencyMs! < 1000, `mute stopped the line in ${stopLatencyMs} ms`);
  assert.ok(
    stopped.audio?.paused === true || stopped.audio?.src === false,
    'audio is still playing after mute',
  );
  log(
    `HUD mute stopped the line in ${stopLatencyMs} ms (paused=${stopped.audio?.paused}, src=${stopped.audio?.src})`,
  );

  await sound.click();
  await page.waitForFunction(
    () => {
      const button = document.querySelector('button[title="Ambiance sonore"]');
      return Boolean(button && button.className.includes('active'));
    },
    undefined,
    { timeout: 2000 },
  );
  log('HUD sound restored');
  await resetAudio(page);
  await bark(page, RESUME_LINE);
  const resumed = await waitPlaying(page);
  assert.equal(resumed.audio?.paused, false, 'ARIA did not speak after the sound came back');
  assert.ok((resumed.audio?.currentTime || 0) > 0.25, 'resumed line has no audio clock');
  log(
    `resumed line playing after mute: ${resumed.audio?.provider} ${resumed.audio?.voice}, ${resumed.audio?.duration}s`,
  );
  await page.waitForFunction(
    () => {
      const w = window as unknown as { __ariaProof?: { audio?: { ended?: boolean } } };
      return w.__ariaProof?.audio?.ended === true;
    },
    undefined,
    { timeout: 20_000 },
  );
  log('resumed line reached its end');

  // Replay the first line: the exact Edge clip is now in the in-memory LRU,
  // so it must start without any new /api/tts request.
  await Promise.all(pendingBodies);
  const ttsBeforeReplay = captured.length;
  await resetAudio(page);
  const replayStartedAt = Date.now();
  await bark(page, SHORT_LINE);
  const replay = await waitPlaying(page, 5000);
  const replayStartLatencyMs = Date.now() - replayStartedAt;
  await page.waitForTimeout(250);
  await Promise.all(pendingBodies);
  const replayNewRequests = captured.length - ttsBeforeReplay;
  assert.equal(replay.audio?.cache, 'memory', 'replay was not served from the in-memory cache');
  assert.equal(replayNewRequests, 0, `replay made ${replayNewRequests} new TTS request(s)`);
  assert.ok(replayStartLatencyMs < 1000, `cache replay started in ${replayStartLatencyMs} ms`);
  assert.ok(
    replayStartLatencyMs < firstStartLatencyMs,
    `cache replay ${replayStartLatencyMs} ms was not faster than the first start ${firstStartLatencyMs} ms`,
  );
  log(
    `cache replay: ${replayStartLatencyMs} ms to playing (first ${firstStartLatencyMs} ms), dataset.cache=memory, 0 new TTS request`,
  );
  await page.waitForFunction(
    () => {
      const w = window as unknown as { __ariaProof?: { audio?: { ended?: boolean } } };
      return w.__ariaProof?.audio?.ended === true;
    },
    undefined,
    { timeout: 20_000 },
  );
  log('cache replay reached its end');

  await resetAudio(page);
  const longStart = Date.now();
  await bark(page, LONG_SOURCE);
  const longStartState = await waitPlaying(page, 30_000);
  const browserDuration = longStartState.proof?.duration || longStartState.audio?.duration || 0;
  assert.ok(browserDuration > 60, `long clip metadata duration is ${browserDuration}s`);
  log(
    `long reply playing: ${longStartState.audio?.provider} ${longStartState.audio?.voice}, ${browserDuration}s, ${longText.length} chars`,
  );
  await page.waitForFunction(
    () => {
      const w = window as unknown as { __ariaProof?: { audio?: { ended?: boolean } } };
      return w.__ariaProof?.audio?.ended === true;
    },
    undefined,
    { timeout: 150_000 },
  );
  await page.waitForTimeout(300);
  await Promise.all(pendingBodies);
  const longEnd = await audioState(page);
  assert.equal(longEnd.proof?.ended, true, 'long clip did not reach ended');
  assert.ok(
    (longEnd.proof?.maxTime || 0) >= browserDuration - 0.5,
    `long clip stopped at ${longEnd.proof?.maxTime}s of ${browserDuration}s`,
  );
  log(
    `long reply ended: max currentTime ${longEnd.proof?.maxTime}s / duration ${browserDuration}s`,
  );

  const longCaptured = captured.filter((entry) => entry.at >= longStart && entry.q.length > 100);
  assert.equal(
    longCaptured.length,
    expectedChunks.length,
    `captured ${longCaptured.length} long TTS responses, expected ${expectedChunks.length}`,
  );
  const requests = expectedChunks.map((chunk, index) => {
    const match = longCaptured.find((entry) => entry.q === chunk);
    assert.ok(match, `missing TTS response for chunk ${index + 1} (${chunk.length} chars)`);
    assert.equal(match.charsHeader, chunk.length, `X-TTS-Chars mismatch on chunk ${index + 1}`);
    assert.match(match.contentType, /^audio\/mpeg/, `chunk ${index + 1} type ${match.contentType}`);
    assert.ok(match.bytes > 1000, `chunk ${index + 1} is ${match.bytes} bytes`);
    return match;
  });
  log(
    `long requests: ${requests.map((entry) => `${entry.q.length} chars / ${entry.bytes} B / X-TTS-Chars ${entry.charsHeader}`).join(' + ')}`,
  );

  const temp = await mkdtemp(join(tmpdir(), 'aetherfall-browser-'));
  let longReply: Record<string, unknown>;
  try {
    const chunkDurations: number[] = [];
    const bodies: Uint8Array[] = [];
    for (const [index, entry] of requests.entries()) {
      const file = join(temp, `chunk-${index + 1}.mp3`);
      await writeFile(file, entry.body);
      const duration = probeDuration(file);
      assert.ok(duration !== null && duration > 1, `chunk ${index + 1} duration ${duration}`);
      chunkDurations.push(duration);
      bodies.push(entry.body);
    }
    const sumDuration = chunkDurations.reduce((sum, value) => sum + value, 0);
    const merged = mergeMp3(
      bodies.map((body) => body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength)),
    );
    const mergedBytes = new Uint8Array(await merged.arrayBuffer());
    await mkdir('evidence', { recursive: true });
    await writeFile(LONG_MERGED, mergedBytes);
    const mergedDuration = probeDuration(LONG_MERGED);
    assert.ok(mergedDuration !== null, 'merged clip has no duration');
    assert.ok(
      Math.abs(mergedDuration! - sumDuration) < 0.5,
      `merged ${mergedDuration}s vs chunks ${sumDuration}s`,
    );
    assert.ok(
      Math.abs(browserDuration - sumDuration) < 1,
      `browser ${browserDuration}s vs chunks ${sumDuration}s`,
    );
    assert.equal(longEnd.speechSynthesisCalls, 0, 'browser speech fallback was used');
    assert.equal(consoleErrors.length, 0, `console errors: ${consoleErrors.join(' | ')}`);
    assert.equal(ttsFailures.length, 0, `TTS failures: ${ttsFailures.join(' | ')}`);

    longReply = {
      textChars: longText.length,
      chunkChars: expectedChunks.map((chunk) => chunk.length),
      requests: requests.map((entry) => ({
        chars: entry.q.length,
        charsHeader: entry.charsHeader,
        bytes: entry.bytes,
        contentType: entry.contentType,
      })),
      chunkDurations,
      sumChunkDurations: sumDuration,
      merged: {
        file: LONG_MERGED,
        bytes: mergedBytes.byteLength,
        durationSeconds: mergedDuration,
        sha256: sha256(mergedBytes),
      },
      browser: {
        durationSeconds: browserDuration,
        maxTimeSeconds: longEnd.proof?.maxTime,
        ended: longEnd.proof?.ended,
        provider: longStartState.audio?.provider,
        voice: longStartState.audio?.voice,
        speechSynthesisCalls: longEnd.speechSynthesisCalls,
        events: longEnd.proof?.events,
        samples: longEnd.proof?.samples,
      },
    };
    log(
      `merged ${mergedBytes.byteLength} B / ${mergedDuration}s = chunks ${chunkDurations.join(' + ')}s`,
    );
  } finally {
    await rm(temp, { recursive: true, force: true });
  }

  const report = {
    phase: 'browser voice proof',
    capturedAt: new Date().toISOString(),
    origin: ORIGIN,
    browser: { name: 'chromium', version: browser.version(), headless: true },
    build,
    mute: {
      firstPlayback: first.audio,
      firstStartLatencyMs,
      stopLatencyMs,
      stoppedAudio: stopped.audio,
      resumedPlayback: resumed.audio,
      speechSynthesisCalls: longEnd.speechSynthesisCalls,
    },
    cache: {
      replayStartLatencyMs,
      replayCache: replay.audio?.cache,
      replayNewTtsRequests: replayNewRequests,
      firstStartLatencyMs,
    },
    longReply,
    checks: {
      audioPlayed: true,
      muteStoppedUnderOneSecond: stopLatencyMs! < 1000,
      voiceSurvivedMute: resumed.audio?.paused === false,
      cacheReplay:
        replay.audio?.cache === 'memory' &&
        replayNewRequests === 0 &&
        replayStartLatencyMs < firstStartLatencyMs,
      longReplyEnded: longEnd.proof?.ended === true,
      noTruncation: requests.every((entry) => entry.charsHeader === entry.q.length),
      browserDurationMatchesChunks: Math.abs(browserDuration - (longReply as any).sumChunkDurations) < 1,
      noBrowserFallback: longEnd.speechSynthesisCalls === 0,
      consoleErrors: consoleErrors.length,
      ttsFailures: ttsFailures.length,
    },
    limits: [
      'No human listening or speech-to-text judgment: this proof observes playback, stop latency, network chunks, X-TTS-Chars, ffprobe durations and the media clock, not pronunciation quality.',
      'The long reply is injected through the app’s own aetherfall:aria-bark event, which feeds the same speechText/chunk/merge/play path as a real ARIA answer.',
      'Chromium is Playwright’s headless build on this machine; the page is the public published origin.',
      'The game is paused during the proof so no authored bark can interrupt the long line.',
      'The cache replay is observed on the same page and voice: the second identical line reports dataset.cache=memory, makes no new /api/tts request and starts faster than the first synthesis.',
    ],
  };
  await writeFile(REPORT, `${JSON.stringify(report, null, 2)}\n`);
  log(`report → ${REPORT}`);
  return report;
}

try {
  await run();
  log('BROWSER VOICE PROOF OK');
} catch (error) {
  log(`BROWSER VOICE PROOF FAILED: ${error instanceof Error ? error.stack : String(error)}`);
  if (activePage) {
    try {
      log(`failure state: ${JSON.stringify(await audioState(activePage))}`);
    } catch {
      /* page may be closed */
    }
  }
  log(`console errors: ${JSON.stringify(consoleErrors)}`);
  log(`TTS failures: ${JSON.stringify(ttsFailures)}`);
  await writeFile(
    REPORT,
    `${JSON.stringify(
      {
        phase: 'browser voice proof',
        capturedAt: new Date().toISOString(),
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        log: lines,
      },
      null,
      2,
    )}\n`,
  );
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  await mkdir('evidence', { recursive: true });
  await writeFile(LOG, `${lines.join('\n')}\n`);
}
