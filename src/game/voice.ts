/**
 * ARIA's voice.
 *
 * The default French voice is Edge's neural Denise, synthesized by the Worker:
 * it answers in about a second, so a long line starts almost immediately. The
 * optional Kokoro narrator (Élodie) is synthesized in the browser by a key-free
 * public Space on Hugging Face — it sends CORS headers, so its audio is fetched
 * directly; that Space runs on CPU at ~1x real time, hence the slower start.
 * The same Worker chain keeps working for the other languages and as a
 * short-budget fallback when the direct Space fails quickly. Successful direct
 * clips are cached in memory; no audio is requested at page load. No account or
 * paid key is involved. The browser's own speech synthesis remains the last
 * resort and is announced discreetly in the panel.
 */

import {
  DEFAULT_EDGE_VOICE,
  DEFAULT_VOICE_ID,
  clampSpeed,
  voiceOption,
  type VoiceOption,
  type VoiceSettings,
} from './voiceConfig';
import { getLang, t } from './i18n';

// The Worker caps one request at 1000 characters, while the LLM may reply
// with 1200. Long replies are split into sentence-sized requests whose audio
// is merged before playback, so the voice never stops mid-sentence.
const SPEECH_CHUNK_CHARS = 850;
const SPEECH_MAX_CHARS = 2600;
// A long reply is split into several Kokoro jobs; each job can queue behind
// other Space users. The browser fallback still takes over if the whole
// narration exceeds this budget.
const DIRECT_TIMEOUT_MS = 75000;
const FALLBACK_TIMEOUT_MS = 6000;
const DIRECT_CHUNK_CHARS = 280;
const CACHE_LIMIT = 8;
const CACHE_MAX_CLIP_BYTES = 4_000_000;
const CACHE_MAX_BYTES = 24_000_000;

const DEFAULT_SETTINGS: VoiceSettings = { voiceId: DEFAULT_VOICE_ID, speed: 1 };

type AudioClip = { blob: Blob; provider: string; voice: string };
type DirectVoiceConfig = { endpoint: string; voice: string; provider: string };

let directVoiceConfigPromise: Promise<DirectVoiceConfig> | null = null;

function parseDirectVoiceConfig(value: unknown): DirectVoiceConfig {
  if (!value || typeof value !== 'object') throw new Error('Invalid voice config');
  const record = value as Record<string, unknown>;
  const endpoint = typeof record.endpoint === 'string' ? record.endpoint.trim() : '';
  const voice = typeof record.voice === 'string' ? record.voice.trim() : '';
  const provider = typeof record.provider === 'string' ? record.provider.trim() : '';
  if (!endpoint || !voice || !provider) throw new Error('Incomplete voice config');

  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw new Error('Invalid voice endpoint');
  }
  if (url.protocol !== 'https:') throw new Error('Voice endpoint must use HTTPS');
  return { endpoint: url.toString().replace(/\/$/, ''), voice, provider };
}

async function directVoiceConfig(): Promise<DirectVoiceConfig> {
  if (!directVoiceConfigPromise) {
    directVoiceConfigPromise = fetch('/api/voice-config', {
      headers: { Accept: 'application/json' },
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Voice config HTTP ${response.status}`);
        return parseDirectVoiceConfig(await response.json());
      })
      .catch((error: unknown) => {
        // Retry on the next narration instead of caching a transient failure.
        directVoiceConfigPromise = null;
        throw error;
      });
  }
  return directVoiceConfigPromise;
}

// Successful clips are cached in memory: the Worker's Edge/Google audio and
// the direct Kokoro audio. Only an exact provider/voice match is stored, so a
// temporary fallback voice is never replayed as if it were the chosen voice.
// Nothing is read from disk at startup and no synthesized text survives a
// page reload.
const audioCache = new Map<string, AudioClip>();
let audioCacheBytes = 0;

function audioCacheKey(text: string, voiceId: string, speed: number): string {
  return `${voiceId}\u0000${speed.toFixed(2)}\u0000${text}`;
}

function readCachedAudio(text: string, voiceId: string, speed: number): AudioClip | null {
  const key = audioCacheKey(text, voiceId, speed);
  const cached = audioCache.get(key);
  if (!cached) return null;
  // Refresh LRU order without growing the map.
  audioCache.delete(key);
  audioCache.set(key, cached);
  return cached;
}

function rememberAudio(text: string, voiceId: string, speed: number, clip: AudioClip) {
  if (clip.blob.size > CACHE_MAX_CLIP_BYTES) return;
  const key = audioCacheKey(text, voiceId, speed);
  const previous = audioCache.get(key);
  if (previous) {
    audioCacheBytes -= previous.blob.size;
    audioCache.delete(key);
  }
  audioCache.set(key, clip);
  audioCacheBytes += clip.blob.size;
  while (audioCache.size > CACHE_LIMIT || audioCacheBytes > CACHE_MAX_BYTES) {
    const oldest = audioCache.entries().next().value;
    if (!oldest) break;
    audioCache.delete(oldest[0]);
    audioCacheBytes -= oldest[1].blob.size;
  }
}

type GradioEvent = { event: string; data: unknown };

export function splitSpeech(text: string, maxChars: number): string[] {
  const chunks: string[] = [];
  let current = '';
  for (const word of text.split(/\s+/)) {
    if (current && current.length + word.length + 1 > maxChars) {
      chunks.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Group whole sentences into TTS requests. Keeping the punctuation boundary
 * intact gives Edge a complete prosodic unit, and rejoining the chunks with
 * single spaces reproduces the normalized text exactly.
 */
export function speechChunks(text: string, maxChars = SPEECH_CHUNK_CHARS): string[] {
  const chunks: string[] = [];
  let current = '';
  const push = (value: string) => {
    if (value.trim()) chunks.push(value.trim());
  };

  for (const raw of text.split(/(?<=[.!?…:;])\s+/)) {
    const sentence = raw.trim();
    if (!sentence) continue;
    if (sentence.length > maxChars) {
      push(current);
      current = '';
      for (const part of splitSpeech(sentence, maxChars)) push(part);
      continue;
    }
    if (current && current.length + 1 + sentence.length > maxChars) {
      push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  push(current);
  return chunks;
}

function parseGradioEvents(body: string): GradioEvent[] {
  const events: GradioEvent[] = [];
  for (const block of body.split(/\r?\n\r?\n/)) {
    if (!block.trim()) continue;
    let event = 'message';
    const dataLines: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    if (!dataLines.length) continue;
    try {
      events.push({ event, data: JSON.parse(dataLines.join('\n')) });
    } catch {
      events.push({ event, data: dataLines.join('\n') });
    }
  }
  return events;
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

function pcmFromWav(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes.length < 44 || readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 4) !== 'WAVE') {
    throw new Error('Kokoro returned non-WAV audio');
  }

  let format: { channels: number; sampleRate: number; bitsPerSample: number } | null = null;
  let data: Uint8Array | null = null;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const id = readAscii(bytes, offset, 4);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (start + size > bytes.length) throw new Error('Kokoro returned a truncated WAV');
    if (id === 'fmt ') {
      format = {
        channels: view.getUint16(start + 2, true),
        sampleRate: view.getUint32(start + 4, true),
        bitsPerSample: view.getUint16(start + 14, true),
      };
      if (view.getUint16(start, true) !== 1) throw new Error('Kokoro returned compressed WAV');
    } else if (id === 'data') {
      data = bytes.subarray(start, start + size);
    }
    offset = start + size + (size % 2);
  }

  if (!format || !data) throw new Error('Kokoro WAV is missing format or data');
  if (format.bitsPerSample !== 16) throw new Error('Kokoro returned non-16-bit WAV');
  return { format, data };
}

function id3v2Length(bytes: Uint8Array): number {
  if (bytes.length < 10 || readAscii(bytes, 0, 3) !== 'ID3') return 0;
  const size =
    ((bytes[6] & 0x7f) << 21) |
    ((bytes[7] & 0x7f) << 14) |
    ((bytes[8] & 0x7f) << 7) |
    (bytes[9] & 0x7f);
  const footer = (bytes[5] & 0x10) !== 0 ? 10 : 0;
  return Math.min(bytes.length, 10 + size + footer);
}

/** Join MP3 frames from consecutive TTS requests, dropping duplicate ID3 tags. */
export function mergeMp3(parts: ArrayBuffer[]): Blob {
  const bodies = parts.map((part) => {
    const bytes = new Uint8Array(part);
    return bytes.subarray(id3v2Length(bytes));
  });
  const total = bodies.reduce((sum, body) => sum + body.length, 0);
  if (!total) throw new Error('TTS returned empty MP3');
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const body of bodies) {
    merged.set(body, offset);
    offset += body.length;
  }
  return new Blob([merged], { type: 'audio/mpeg' });
}

export function mergeWav(parts: ArrayBuffer[]): Blob {
  const decoded = parts.map(pcmFromWav);
  const first = decoded[0].format;
  for (const part of decoded) {
    if (
      part.format.channels !== first.channels ||
      part.format.sampleRate !== first.sampleRate ||
      part.format.bitsPerSample !== first.bitsPerSample
    ) {
      throw new Error('Kokoro returned inconsistent WAV chunks');
    }
  }

  const blockAlign = (first.channels * first.bitsPerSample) / 8;
  const silenceBytes = Math.round(first.sampleRate * 0.12) * blockAlign;
  const total = decoded.reduce(
    (sum, part, index) => sum + part.data.length + (index ? silenceBytes : 0),
    0,
  );
  const wav = new Uint8Array(44 + total);
  const view = new DataView(wav.buffer);
  const writeAscii = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      wav[offset + index] = value.charCodeAt(index);
    }
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + total, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, first.channels, true);
  view.setUint32(24, first.sampleRate, true);
  view.setUint32(28, first.sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, first.bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, total, true);

  let offset = 44;
  decoded.forEach((part, index) => {
    if (index) offset += silenceBytes;
    wav.set(part.data, offset);
    offset += part.data.length;
  });
  return new Blob([wav], { type: 'audio/wav' });
}

async function directKokoro(
  text: string,
  speed: number,
  config: DirectVoiceConfig,
  signal: AbortSignal,
): Promise<AudioClip> {
  const endpoint = new URL(config.endpoint);
  const chunks = speechChunks(text, DIRECT_CHUNK_CHARS);
  if (!chunks.length) throw new Error('Kokoro received no text');
  const parts: ArrayBuffer[] = [];

  for (const chunk of chunks) {
    const submit = await fetch(config.endpoint, {
      method: 'POST',
      // The Space's current Gradio build rejects a body without a charset
      // (HTTP 400 "There was an error parsing the body") even though the
      // payload is valid JSON. Keep the charset explicit for the direct call.
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        data: [chunk, config.voice, speed],
      }),
      signal,
    });
    if (!submit.ok) throw new Error(`Kokoro direct HTTP ${submit.status}`);
    const job = (await submit.json()) as { event_id?: unknown };
    if (typeof job.event_id !== 'string' || !job.event_id) {
      throw new Error('Kokoro direct returned no event id');
    }

    const poll = await fetch(
      `${config.endpoint}/${encodeURIComponent(job.event_id)}`,
      { headers: { Accept: 'text/event-stream' }, signal },
    );
    if (!poll.ok) throw new Error(`Kokoro direct poll HTTP ${poll.status}`);
    const events = parseGradioEvents(await poll.text());
    const complete = events.find((event) => event.event === 'complete');
    if (!complete) throw new Error('Kokoro direct did not complete');
    const file = Array.isArray(complete.data) ? complete.data[0] : null;
    if (!file || typeof file !== 'object' || typeof file.url !== 'string') {
      throw new Error('Kokoro direct returned no audio file');
    }
    let audioUrl: URL;
    try {
      audioUrl = new URL(file.url);
    } catch {
      throw new Error('Kokoro direct returned an invalid audio URL');
    }
    if (audioUrl.protocol !== 'https:' || audioUrl.hostname !== endpoint.hostname) {
      throw new Error('Kokoro direct returned an unexpected audio host');
    }

    const audio = await fetch(audioUrl, { signal });
    if (!audio.ok) throw new Error(`Kokoro direct audio HTTP ${audio.status}`);
    const buffer = await audio.arrayBuffer();
    if (buffer.byteLength < 1000) throw new Error('Kokoro direct returned no audio');
    parts.push(buffer);
  }

  return {
    blob: parts.length === 1 ? new Blob([parts[0]], { type: 'audio/wav' }) : mergeWav(parts),
    provider: config.provider,
    voice: config.voice,
  };
}

function ttsUrl(text: string, voice: string, speed: number): string {
  // The Worker derives the locale from the requested voice. Sending a short
  // `lang=fr` as well made older deployed Workers reject the request.
  return `/api/tts?voice=${encodeURIComponent(voice)}&rate=${speed.toFixed(2)}&q=${encodeURIComponent(text)}`;
}

async function fetchWorkerClip(
  text: string,
  voice: string,
  speed: number,
  signal: AbortSignal,
): Promise<AudioClip> {
  const response = await fetch(ttsUrl(text, voice, speed), { signal });
  if (!response.ok) throw new Error(`TTS HTTP ${response.status}`);
  const provider = response.headers.get('X-TTS-Provider') || 'tts-fallback';
  const servedVoice = response.headers.get('X-TTS-Voice') || '';
  const reportedChars = Number(response.headers.get('X-TTS-Chars') || '0');
  // A truncated upstream response would otherwise sound like a finished line.
  if (reportedChars && reportedChars !== text.length) {
    throw new Error(`TTS truncation ${reportedChars}/${text.length}`);
  }
  const blob = await response.blob();
  if (blob.size < 1000) throw new Error('TTS returned no audio');
  return { blob, provider, voice: servedVoice || voice };
}

async function fetchWorkerAudio(
  text: string,
  voice: string,
  speed: number,
  signal: AbortSignal,
): Promise<AudioClip> {
  const chunks = speechChunks(text, SPEECH_CHUNK_CHARS);
  if (!chunks.length) throw new Error('TTS received no text');
  // Requests run in parallel: a 1200-character reply still starts in about
  // the time of its slowest half instead of waiting for two full syntheses.
  const clips = await Promise.all(
    chunks.map((chunk) => fetchWorkerClip(chunk, voice, speed, signal)),
  );
  const first = clips[0];
  if (!first) throw new Error('TTS returned no audio');
  if (clips.length === 1) return first;

  const types = new Set(clips.map((clip) => clip.blob.type.split(';')[0]));
  if (types.size !== 1) throw new Error('TTS returned mixed audio formats');
  const type = [...types][0];
  const parts = await Promise.all(clips.map((clip) => clip.blob.arrayBuffer()));
  const blob =
    type === 'audio/wav'
      ? mergeWav(parts)
      : type === 'audio/mpeg' || type === 'audio/mp3'
        ? mergeMp3(parts)
        : null;
  if (!blob) throw new Error(`TTS returned unsupported ${type}`);
  return { blob, provider: first.provider, voice: first.voice };
}

export function speechText(text: string): string {
  // These substitutions are French-specific; the voice is also used for the
  // other UI languages and must not insert French words there.
  const speech = getLang() === 'fr'
    ? text
        .replace(/ÆTHERFALL/gi, 'Étherfall')
        .replace(/AETHERFALL/gi, 'Étherfall')
        .replace(/\bXylos\s*-\s*9\b/gi, 'Xylos neuf')
        .replace(/\bXylos\s+9\b/gi, 'Xylos neuf')
        .replace(/\bR\s*&\s*D\b/gi, 'recherche et développement')
        .replace(/\bIA\b/gi, 'intelligence artificielle')
        .replace(/\bFE\b/g, 'ferrite')
        .replace(/\bCR\b/g, 'cristal')
        // Game numbers are built with toFixed (0.6); French TTS must hear the
        // decimal comma, not an English point.
        .replace(/(\d)\.(\d)/g, '$1,$2')
        .replace(/\s*\/\s*cycle\b/gi, ' par cycle')
        .replace(/±\s*/g, 'plus ou moins ')
        .replace(/−/g, 'moins ')
        // Edge reads a bare "+" as "plus", but spelling it out keeps every
        // provider deterministic and makes the ASR/WER reference explicit.
        .replace(/\s*\+\s*/g, ' plus ')
        .replace(/\s*%\s*/g, ' pour cent ')
        // Event copy uses comparison symbols; "au moins/au plus" is shorter
        // and more natural than relying on each TTS engine's own expansion.
        .replace(/≥/g, ' au moins ')
        .replace(/≤/g, ' au plus ')
        .replace(/\s*×\s*/g, ' fois ')
        .replace(/⚡/g, ' unités d’énergie')
    : text;
  return speech
    .replace(/\*\*/g, '')
    .replace(/[#*_`]/g, '')
    .replace(/\s*[·•]\s*/g, ', ')
    .replace(/\s*[—–]\s*/g, '. ')
    .replace(/(\d)\s*\/\s*(\d)/g, (_match: string, a: string, b: string) =>
      `${a} ${t('speech.ratio')} ${b}`,
    )
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, SPEECH_MAX_CHARS);
}

type VoiceEvents = {
  onStart: () => void;
  onEnd: () => void;
  onFail: (error?: unknown) => void;
  onFallback?: (message: string) => void;
  /** Live audio clock, used to keep the displayed subtitle on the spoken sentence. */
  onTime?: (currentTime: number, duration: number) => void;
};

export function isAutoplayBlocked(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: string }).name === 'NotAllowedError'
  );
}

function providerLabel(provider: string): string {
  if (provider.startsWith('kokoro-')) return 'Kokoro';
  if (provider === 'google-translate') return 'Google Translate';
  if (provider === 'microsoft-edge-neural') return 'Edge';
  return provider || 'le secours';
}

function announceWorkerFallback(
  events: VoiceEvents,
  option: VoiceOption,
  provider: string,
  servedVoice: string,
) {
  const shortName = option.label.split(' — ')[0];
  const expectedProvider = option.provider ?? 'microsoft-edge-neural';
  if (provider !== expectedProvider) {
    // A Kokoro line can be served by Edge. Name the voice that actually
    // spoke instead of only announcing the provider.
    const edgeVoice = provider === 'microsoft-edge-neural' ? servedVoice : '';
    events.onFallback?.(
      edgeVoice
        ? t('voice.fallbackVoice', { name: shortName, voice: edgeVoice })
        : t('voice.fallbackProvider', { name: shortName, provider: providerLabel(provider) }),
    );
  } else if (
    expectedProvider === 'microsoft-edge-neural' &&
    servedVoice &&
    servedVoice !== option.voice
  ) {
    events.onFallback?.(t('voice.fallbackVoice', { name: shortName, voice: servedVoice }));
  }
}

export class AriaVoice {
  private el: HTMLAudioElement | null = null;
  private token = 0;
  private controller: AbortController | null = null;
  private objectUrl: string | null = null;
  private cancelPlayback: (() => void) | null = null;

  /** Bind the hidden audio element rendered by the panel. */
  bind(element: HTMLAudioElement) {
    if (element) this.el = element;
  }

  stop() {
    this.token += 1;
    this.controller?.abort();
    this.controller = null;
    this.cancelPlayback?.();
    this.cancelPlayback = null;
    const el = this.el;
    if (!el) return;
    el.onplaying = null;
    el.onended = null;
    el.onerror = null;
    el.onloadedmetadata = null;
    el.ontimeupdate = null;
    el.pause();
    this.detach(el);
    el.playbackRate = 1;
    el.defaultPlaybackRate = 1;
    el.preservesPitch = true;
    this.revoke();
    el.dataset.provider = '';
    el.dataset.voice = '';
    el.dataset.cache = '';
    el.dataset.playback = '';
    el.dataset.duration = '';
  }

  async play(text: string, events: VoiceEvents, settings: VoiceSettings = DEFAULT_SETTINGS) {
    this.stop();
    const token = this.token;
    const el = this.el;
    if (!el || !text.trim()) {
      events.onFail(new Error('Audio indisponible'));
      return;
    }

    const option = voiceOption(settings.voiceId);
    const speed = clampSpeed(settings.speed);
    const controller = new AbortController();
    this.controller = controller;
    let timedOut = false;
    let requestTimeout: number | null = null;
    const clearRequestTimeout = () => {
      if (requestTimeout === null) return;
      window.clearTimeout(requestTimeout);
      requestTimeout = null;
    };
    const direct = option.id === 'kokoro-fr';
    // Direct Kokoro gets the long budget. Explicit Edge voices still use the
    // Worker's 60 s chain because it may try several upstream services.
    requestTimeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, direct ? DIRECT_TIMEOUT_MS : 60000);

    try {
      if (direct) {
        const cached = readCachedAudio(text, option.id, speed);
        if (cached) {
          clearRequestTimeout();
          await this.playBlob(
            el,
            cached.blob,
            cached.provider,
            cached.voice,
            token,
            events,
            'memory',
          );
          return;
        }

        let directError: unknown = new Error('Kokoro direct failed');
        let directReady = false;
        try {
          const audio = await directKokoro(
            text,
            speed,
            await directVoiceConfig(),
            controller.signal,
          );
          if (token !== this.token) return;
          clearRequestTimeout();
          directReady = true;
          rememberAudio(text, option.id, speed, audio);
          await this.playBlob(el, audio.blob, audio.provider, audio.voice, token, events, 'direct');
          return;
        } catch (error) {
          if (directReady || token !== this.token) throw error;
          // A timeout already consumed the useful budget: go straight to the
          // browser instead of chaining a second slow upstream call.
          if (timedOut || controller.signal.aborted) throw error;
          directError = error;
        }

        clearRequestTimeout();
        const served = await this.playEdgeFallback(el, text, option, speed, token, events);
        if (served) return;
        throw directError;
      }

      const cached = readCachedAudio(text, option.id, speed);
      if (cached) {
        clearRequestTimeout();
        announceWorkerFallback(events, option, cached.provider, cached.voice);
        await this.playBlob(
          el,
          cached.blob,
          cached.provider,
          cached.voice,
          token,
          events,
          'memory',
        );
        return;
      }

      const audio = await fetchWorkerAudio(text, option.voice, speed, controller.signal);
      if (token !== this.token) return;
      clearRequestTimeout();
      announceWorkerFallback(events, option, audio.provider, audio.voice);
      const expectedProvider = option.provider ?? 'microsoft-edge-neural';
      if (audio.provider === expectedProvider && audio.voice === option.voice) {
        rememberAudio(text, option.id, speed, audio);
      }
      await this.playBlob(el, audio.blob, audio.provider, audio.voice, token, events);
    } catch (error) {
      if (token === this.token && (timedOut || !controller.signal.aborted)) events.onFail(error);
    } finally {
      clearRequestTimeout();
    }
  }

  private async playEdgeFallback(
    el: HTMLAudioElement,
    text: string,
    option: VoiceOption,
    speed: number,
    token: number,
    events: VoiceEvents,
  ): Promise<boolean> {
    const controller = new AbortController();
    this.controller = controller;
    let timeout: number | null = window.setTimeout(() => controller.abort(), FALLBACK_TIMEOUT_MS);
    let audio: AudioClip;
    try {
      audio = await fetchWorkerAudio(text, DEFAULT_EDGE_VOICE, speed, controller.signal);
    } catch {
      return false;
    } finally {
      if (timeout !== null) window.clearTimeout(timeout);
      timeout = null;
    }

    if (token !== this.token) return true;
    const shortName = option.label.split(' — ')[0];
    events.onFallback?.(
      audio.provider === 'microsoft-edge-neural' && audio.voice
        ? t('voice.fallbackVoice', { name: shortName, voice: audio.voice })
        : t('voice.fallbackProvider', {
            name: shortName,
            provider: providerLabel(audio.provider),
          }),
    );
    await this.playBlob(el, audio.blob, audio.provider, audio.voice, token, events);
    return true;
  }

  private playBlob(
    el: HTMLAudioElement,
    blob: Blob,
    provider: string,
    voice: string,
    token: number,
    events: VoiceEvents,
    cache = 'worker',
  ): Promise<void> {
    if (token !== this.token) return Promise.resolve();
    this.revoke();
    const url = URL.createObjectURL(blob);
    this.objectUrl = url;
    el.dataset.provider = provider;
    el.dataset.voice = voice;
    el.dataset.cache = cache;
    el.dataset.playback = 'loading';
    el.dataset.duration = '';

    return new Promise((resolve, reject) => {
      let settled = false;
      let started = false;

      const cleanup = () => {
        el.onplaying = null;
        el.onended = null;
        el.onerror = null;
        el.onloadedmetadata = null;
        el.ontimeupdate = null;
      };
      const finish = () => {
        settled = true;
        this.cancelPlayback = null;
        cleanup();
      };
      const cancel = () => {
        if (settled) return;
        finish();
        this.revoke();
        resolve();
      };
      this.cancelPlayback = cancel;
      const fail = (error: unknown) => {
        if (settled) return;
        if (token !== this.token) {
          // stop() already cleared this playback and installed the handlers
          // for the next one; do not touch the shared element here.
          settled = true;
          reject(error);
          return;
        }
        finish();
        el.dataset.playback = 'error';
        this.revoke();
        this.detach(el);
        reject(error);
      };
      const done = () => {
        if (settled) return;
        finish();
        el.dataset.playback = 'ended';
        this.revoke();
        this.detach(el);
        resolve();
      };

      el.onloadedmetadata = () => {
        if (token !== this.token) return;
        if (Number.isFinite(el.duration) && el.duration > 0) {
          el.dataset.duration = el.duration.toFixed(2);
        }
      };
      el.onplaying = () => {
        if (token !== this.token || settled) return;
        el.dataset.playback = 'playing';
        if (!started) {
          started = true;
          events.onStart();
        }
      };
      el.ontimeupdate = () => {
        if (token !== this.token || settled) return;
        const duration = Number.isFinite(el.duration) ? el.duration : 0;
        events.onTime?.(el.currentTime, duration);
      };
      el.onended = () => {
        if (token !== this.token || settled) return;
        events.onEnd();
        done();
      };
      el.onerror = () => fail(new Error('Lecture audio impossible'));

      el.src = url;
      el.load();
      // Every provider applies the requested rate server-side, so leave the
      // audio element at 1× and avoid resampling artefacts.
      el.defaultPlaybackRate = 1;
      el.playbackRate = 1;
      el.preservesPitch = true;

      const startedPlayback = el.play();
      if (startedPlayback) {
        void startedPlayback.catch(fail);
      }
    });
  }

  private detach(el: HTMLAudioElement) {
    el.removeAttribute('src');
    el.load();
  }

  private revoke() {
    if (!this.objectUrl) return;
    URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
  }
}
