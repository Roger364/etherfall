/**
 * ÆTHERFALL worker.
 * Serves the static bundle and exposes a same-origin, key-free TTS chain:
 * Kokoro voices on public Hugging Face Spaces for the narrator, then Edge
 * neural through the Read Aloud WebSocket, then Google Translate as the last
 * resort. The browser calls this Worker for every line; there is no third-party
 * API key or account.
 *
 * Edge-TTS protocol ported from rany2/edge-tts (Sec-MS-GEC v2, drm.py) and the
 * MIT-licensed DIYgod/cloudflare-edge-tts Worker.
 */

const ARIA_VOICE = 'fr-FR-DeniseNeural';
const KOKORO_MAX_CHARS = 300;
const KOKORO_TIMEOUT_MS = 30000;
const PENDROKAR_HOST = 'pendrokar-kokoro-tts.hf.space';
const AI_MODELS = ['openai-fast'];
const AI_TEXT_DEFAULTS = {
  enabled: true,
  profile: 'conseiller',
  tone: 'calme',
  style: 'tactique',
  detail: 'standard',
  language: 'auto',
  maxSentences: 3,
  maxWords: 60,
  maxTokens: 200,
  temperature: 0.7,
  historyDepth: 8,
  loreStrict: true,
  offline: 'local',
  retryMs: 50000,
  modelProfile: 'openai-fast',
};

function nativeKokoro({ host, voice, locale, provider, label, upstream }) {
  return {
    host,
    endpoint: 'predict',
    label,
    maxChars: KOKORO_MAX_CHARS,
    provider,
    servedVoice: voice,
    lang: locale,
    payload: (text, speed) => ({ data: [text, voice, speed] }),
    upstream,
  };
}

function pendrokarKokoro(voice, locale, code, provider) {
  return {
    host: PENDROKAR_HOST,
    endpoint: 'generate_first',
    label: 'Kokoro',
    maxChars: KOKORO_MAX_CHARS,
    provider,
    servedVoice: voice,
    lang: locale,
    payload: (text, speed) => ({ data: [text, voice, speed, false, code] }),
    upstream: 'https://huggingface.co/spaces/Pendrokar/Kokoro-TTS',
  };
}

const KOKORO_PROFILES = {
  'kokoro-fr': nativeKokoro({
    host: 'mowdep-kokoro-french.hf.space',
    voice: 'ff_siwis',
    locale: 'fr-FR',
    provider: 'kokoro-fr-space',
    label: 'Kokoro FR',
    upstream: 'https://huggingface.co/spaces/Mowdep/kokoro-french',
  }),
  'kokoro-fr-heart': pendrokarKokoro('af_heart', 'fr-FR', 'fr', 'kokoro-multi-space'),
  'kokoro-fr-emma': pendrokarKokoro('bf_emma', 'fr-FR', 'fr', 'kokoro-multi-space'),

  'kokoro-en-heart': pendrokarKokoro('af_heart', 'en-US', 'en-us', 'kokoro-en-space'),
  'kokoro-en-bella': pendrokarKokoro('af_bella', 'en-US', 'en-us', 'kokoro-en-space'),
  'kokoro-en-nicole': pendrokarKokoro('af_nicole', 'en-US', 'en-us', 'kokoro-en-space'),
  'kokoro-en-sarah': pendrokarKokoro('af_sarah', 'en-US', 'en-us', 'kokoro-en-space'),
  'kokoro-en-nova': pendrokarKokoro('af_nova', 'en-US', 'en-us', 'kokoro-en-space'),
  'kokoro-en-michael': pendrokarKokoro('am_michael', 'en-US', 'en-us', 'kokoro-en-space'),
  'kokoro-en-fenrir': pendrokarKokoro('am_fenrir', 'en-US', 'en-us', 'kokoro-en-space'),
  'kokoro-en-onyx': pendrokarKokoro('am_onyx', 'en-US', 'en-us', 'kokoro-en-space'),
  'kokoro-en-emma': pendrokarKokoro('bf_emma', 'en-US', 'en-us', 'kokoro-en-space'),
  'kokoro-en-isabella': pendrokarKokoro('bf_isabella', 'en-US', 'en-us', 'kokoro-en-space'),
  'kokoro-en-george': pendrokarKokoro('bm_george', 'en-US', 'en-us', 'kokoro-en-space'),
  'kokoro-en-daniel': pendrokarKokoro('bm_daniel', 'en-US', 'en-us', 'kokoro-en-space'),

  'kokoro-it-sara': nativeKokoro({
    host: 'leonelhs-kokoro-tts-italian.hf.space',
    voice: 'if_sara',
    locale: 'it-IT',
    provider: 'kokoro-it-space',
    label: 'Kokoro IT',
    upstream: 'https://huggingface.co/spaces/leonelhs/kokoro-tts-italian',
  }),
  'kokoro-it-nicola': nativeKokoro({
    host: 'leonelhs-kokoro-tts-italian.hf.space',
    voice: 'im_nicola',
    locale: 'it-IT',
    provider: 'kokoro-it-space',
    label: 'Kokoro IT',
    upstream: 'https://huggingface.co/spaces/leonelhs/kokoro-tts-italian',
  }),

  'kokoro-es-dora': nativeKokoro({
    host: 'leonelhs-kokoro-tts-spanish.hf.space',
    voice: 'ef_dora',
    locale: 'es-ES',
    provider: 'kokoro-es-space',
    label: 'Kokoro ES',
    upstream: 'https://huggingface.co/spaces/leonelhs/kokoro-tts-spanish',
  }),
  'kokoro-es-alex': nativeKokoro({
    host: 'leonelhs-kokoro-tts-spanish.hf.space',
    voice: 'em_alex',
    locale: 'es-ES',
    provider: 'kokoro-es-space',
    label: 'Kokoro ES',
    upstream: 'https://huggingface.co/spaces/leonelhs/kokoro-tts-spanish',
  }),
  'kokoro-es-santa': nativeKokoro({
    host: 'leonelhs-kokoro-tts-spanish.hf.space',
    voice: 'em_santa',
    locale: 'es-ES',
    provider: 'kokoro-es-space',
    label: 'Kokoro ES',
    upstream: 'https://huggingface.co/spaces/leonelhs/kokoro-tts-spanish',
  }),

  'kokoro-de-heart': pendrokarKokoro('af_heart', 'de-DE', 'de', 'kokoro-multi-space'),
  'kokoro-de-michael': pendrokarKokoro('am_michael', 'de-DE', 'de', 'kokoro-multi-space'),
};

// Kokoro may spend 30 s on a cold Space. Keep a further 25 s so Edge and
// Google can still answer after that timeout instead of inheriting an
// exhausted chain budget.
const TTS_FALLBACK_RESERVE_MS = 25000;
const TTS_DEADLINE_MS = KOKORO_TIMEOUT_MS + TTS_FALLBACK_RESERVE_MS;
const TTS_MAX = 1000;
const TTS_RATE_WINDOW_MS = 60000;
const TTS_RATE_MAX = 30;
// Best-effort per-isolate limiter: the project has no KV binding, so this
// stops a single instance from being hammered without adding infrastructure.
const ttsRateWindows = new Map();

function ttsRateLimit(request) {
  const key = request.headers.get('CF-Connecting-IP') || 'unknown';
  const now = Date.now();
  let bucket = ttsRateWindows.get(key);
  if (!bucket || now - bucket.startedAt >= TTS_RATE_WINDOW_MS) {
    bucket = { startedAt: now, count: 0 };
    ttsRateWindows.set(key, bucket);
  }
  bucket.count += 1;

  if (ttsRateWindows.size > 2048) {
    for (const [entryKey, entry] of ttsRateWindows) {
      if (now - entry.startedAt >= TTS_RATE_WINDOW_MS) ttsRateWindows.delete(entryKey);
    }
  }

  if (bucket.count <= TTS_RATE_MAX) return 0;
  return Math.max(1, Math.ceil((bucket.startedAt + TTS_RATE_WINDOW_MS - now) / 1000));
}
const CHAT_RATE_WINDOW_MS = 60000;
const CHAT_RATE_MAX = 20;
const chatRateWindows = new Map();

function chatRateLimit(request) {
  const key = request.headers.get('CF-Connecting-IP') || 'unknown';
  const now = Date.now();
  let bucket = chatRateWindows.get(key);
  if (!bucket || now - bucket.startedAt >= CHAT_RATE_WINDOW_MS) {
    bucket = { startedAt: now, count: 0 };
    chatRateWindows.set(key, bucket);
  }
  bucket.count += 1;

  if (chatRateWindows.size > 2048) {
    for (const [entryKey, entry] of chatRateWindows) {
      if (now - entry.startedAt >= CHAT_RATE_WINDOW_MS) chatRateWindows.delete(entryKey);
    }
  }

  if (bucket.count <= CHAT_RATE_MAX) return 0;
  return Math.max(1, Math.ceil((bucket.startedAt + CHAT_RATE_WINDOW_MS - now) / 1000));
}

const SUPPORTED_LOCALES = new Set([
  'fr-FR',
  'fr-CA',
  'fr-BE',
  'fr-CH',
  'en-US',
  'en-GB',
  'en-AU',
  'en-CA',
  'en-IE',
  'en-IN',
  'it-IT',
  'de-DE',
  'de-AT',
  'de-CH',
  'es-ES',
  'es-MX',
  'es-AR',
  'es-CO',
  'es-CL',
  'es-PE',
]);
const DEFAULT_VOICE_BY_LOCALE = {
  'fr-FR': 'fr-FR-DeniseNeural',
  'fr-CA': 'fr-CA-SylvieNeural',
  'fr-BE': 'fr-BE-CharlineNeural',
  'fr-CH': 'fr-CH-ArianeNeural',
  'en-US': 'en-US-AvaNeural',
  'en-GB': 'en-GB-SoniaNeural',
  'en-AU': 'en-AU-NatashaNeural',
  'en-CA': 'en-CA-ClaraNeural',
  'en-IE': 'en-IE-EmilyNeural',
  'en-IN': 'en-IN-NeerjaNeural',
  'it-IT': 'it-IT-ElsaNeural',
  'de-DE': 'de-DE-KatjaNeural',
  'de-AT': 'de-AT-IngridNeural',
  'de-CH': 'de-CH-LeniNeural',
  'es-ES': 'es-ES-ElviraNeural',
  'es-MX': 'es-MX-DaliaNeural',
  'es-AR': 'es-AR-ElenaNeural',
  'es-CO': 'es-CO-SalomeNeural',
  'es-CL': 'es-CL-CatalinaNeural',
  'es-PE': 'es-PE-CamilaNeural',
};
const ALLOWED_VOICES = new Set([
  ...Object.keys(KOKORO_PROFILES),
  'fr-FR-VivienneMultilingualNeural',
  'fr-FR-DeniseNeural',
  'fr-FR-EloiseNeural',
  'fr-FR-HenriNeural',
  'fr-FR-RemyMultilingualNeural',
  'fr-BE-CharlineNeural',
  'fr-BE-GerardNeural',
  'fr-CA-AntoineNeural',
  'fr-CA-JeanNeural',
  'fr-CA-SylvieNeural',
  'fr-CA-ThierryNeural',
  'fr-CH-ArianeNeural',
  'fr-CH-FabriceNeural',
  'en-US-AvaNeural',
  'en-US-AndrewNeural',
  'en-US-EmmaNeural',
  'en-US-BrianNeural',
  'en-US-AnaNeural',
  'en-US-AriaNeural',
  'en-US-AvaMultilingualNeural',
  'en-US-BrianMultilingualNeural',
  'en-US-ChristopherNeural',
  'en-US-EmmaMultilingualNeural',
  'en-US-EricNeural',
  'en-US-GuyNeural',
  'en-US-JennyNeural',
  'en-US-MichelleNeural',
  'en-US-RogerNeural',
  'en-US-SteffanNeural',
  'en-GB-LibbyNeural',
  'en-GB-MaisieNeural',
  'en-GB-RyanNeural',
  'en-GB-SoniaNeural',
  'en-GB-ThomasNeural',
  'en-AU-NatashaNeural',
  'en-CA-ClaraNeural',
  'en-CA-LiamNeural',
  'en-IE-ConnorNeural',
  'en-IE-EmilyNeural',
  'en-IN-NeerjaNeural',
  'en-IN-NeerjaExpressiveNeural',
  'en-IN-PrabhatNeural',
  'it-IT-ElsaNeural',
  'it-IT-DiegoNeural',
  'it-IT-IsabellaNeural',
  'de-DE-KatjaNeural',
  'de-DE-ConradNeural',
  'de-DE-TanjaNeural',
  'de-DE-ChristophNeural',
  'de-AT-IngridNeural',
  'de-AT-JonasNeural',
  'de-CH-JanNeural',
  'de-CH-LeniNeural',
  'es-ES-ElviraNeural',
  'es-ES-AlvaroNeural',
  'es-ES-XimenaNeural',
  'es-MX-DaliaNeural',
  'es-MX-JorgeNeural',
  'es-AR-ElenaNeural',
  'es-AR-TomasNeural',
  'es-CO-GonzaloNeural',
  'es-CO-SalomeNeural',
  'es-CL-CatalinaNeural',
  'es-CL-LorenzoNeural',
  'es-PE-AlexNeural',
  'es-PE-CamilaNeural',
]);

function voiceLocale(voice) {
  const profile = KOKORO_PROFILES[voice];
  if (profile) return profile.lang;
  const match =
    /^(fr-(?:FR|CA|BE|CH)|en-(?:US|GB|AU|CA|IE|IN)|it-IT|de-(?:DE|AT|CH)|es-(?:ES|MX|AR|CO|CL|PE))-/.exec(
      voice,
    );
  return match ? match[1] : '';
}

const WIN_EPOCH_SECONDS = 11644473600;
const TOKEN_WINDOW_SECONDS = 300;

const SHA256_INITIAL = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
  0x1f83d9ab, 0x5be0cd19,
];
const SHA256_PREFIX_STATE = [
  0xfd9fbea2, 0x91243ce7, 0xbe499094, 0xcd2e1e0a, 0x6c006f49, 0x04bd35ab,
  0xfeb0a7e4, 0x03effbd2,
];
const SHA256_PREFIX_SCHEDULE = [
  0xeb24bf9e, 0x1558691f, 0xa0c09ee2, 0x0cfa32ba, 0xa622ee8c, 0xd1dd9491,
  0xc0dd25a0, 0xf9e70ab6, 0xf0c31573, 0x7058ce4e, 0x7188e606, 0x00e5ab33,
  0xd258b060, 0x72766564,
];
const SHA256_ROUND_CONSTANTS = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const SHA256_ROUND_14_ADJUSTMENT = 0xc9dc06a7;
const SHA256_PREFIX_BLOCK_CONSTANTS = SHA256_ROUND_CONSTANTS.map((constant, index) =>
  index === 14 ? SHA256_ROUND_14_ADJUSTMENT : constant,
);
const SHA256_SIGMA0_ADJUSTMENT = 0x059c0b80;
const SHA256_SIGMA1_ADJUSTMENT = 0x000b92c0;

const CS64_COEFFICIENTS = [
  [0xe82e91b1, 0xb32700d0],
  [0x44de24c6, 0x88dff51d],
  [0x3beb65bc, 0x29514038],
  [0xc89c5933, 0xb328cbdf],
  [0x8d1ec211, 0xd405b4d5],
  [0x314ef5d5, 0x26e55f3c],
  [0xe92491b1, 0x607801c6],
  [0xf0a5b9d5, 0x82b2c1fb],
  [0x06064cf3, 0xfa51a3da],
  [0xda79fa60, 0x207cc464],
  [0xbed20560, 0x3c3c74f3],
  [0x89f9c9f8, 0xd2d14b61],
  [0x35fa38c6, 0xbb04a2c1],
  [0xcb49e3c6, 0xc5626167],
];
const CS64_FACTOR = 0x82893933;
const CS64_ADJUSTMENT0 = 0xf2f90b1a;
const CS64_ADJUSTMENT1 = 0x0b1a0000;

function rotr(value, bits) {
  return ((value >>> bits) | (value << (32 - bits))) >>> 0;
}

function rol16(value) {
  return ((value << 16) | (value >>> 16)) >>> 0;
}

function sigma0(value) {
  return (rotr(value, 7) ^ rotr(value, 18) ^ (value >>> 3)) >>> 0;
}

function sigma1(value) {
  return (rotr(value, 17) ^ rotr(value, 19) ^ (value >>> 10)) >>> 0;
}

function expandSchedule(words, firstWord = 16) {
  for (let index = firstWord; index < 64; index += 1) {
    words[index] =
      (sigma1(words[index - 2]) +
        words[index - 7] +
        sigma0(words[index - 15]) +
        words[index - 16]) >>>
      0;
  }
}

function compress(state, words, firstRound = 0) {
  const constants =
    firstRound === 14 ? SHA256_PREFIX_BLOCK_CONSTANTS : SHA256_ROUND_CONSTANTS;
  let [a, b, c, d, e, f, g, h] = state;

  for (let index = firstRound; index < 64; index += 1) {
    const t1 =
      (h +
        (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) +
        (g ^ (e & (f ^ g))) +
        constants[index] +
        words[index]) >>>
      0;
    const t2 =
      ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) | (c & (a | b)))) >>>
      0;
    h = g;
    g = f;
    f = e;
    e = (d + t1) >>> 0;
    d = c;
    c = b;
    b = a;
    a = (t1 + t2) >>> 0;
  }

  return [a, b, c, d, e, f, g, h];
}

function prefixBlockState(payload) {
  const words = new Array(14).fill(0);
  words.push((payload[0] << 16) | (payload[1] << 8) | payload[2]);
  words.push(
    ((payload[3] << 24) |
      (payload[4] << 16) |
      (payload[5] << 8) |
      payload[6]) >>>
      0,
  );

  for (let index = 16; index < 30; index += 1) {
    let value =
      SHA256_PREFIX_SCHEDULE[index - 16] +
      (index === 16
        ? (sigma1(words[14]) ^ SHA256_SIGMA1_ADJUSTMENT) >>> 0
        : sigma1(words[index - 2]));
    if (index >= 21) {
      value += words[index - 7];
    }
    if (index === 29) {
      value += (sigma0(words[14]) ^ SHA256_SIGMA0_ADJUSTMENT) >>> 0;
    }
    words.push(value >>> 0);
  }

  words.push(
    (sigma1(words[28]) +
      words[23] +
      sigma0(words[15]) +
      words[14] +
      SHA256_ROUND_14_ADJUSTMENT -
      SHA256_ROUND_CONSTANTS[14]) >>>
      0,
  );
  expandSchedule(words, 31);

  const working = compress(SHA256_PREFIX_STATE, words, 14);
  return SHA256_INITIAL.map((value, index) => (value + working[index]) >>> 0);
}

function sha256Digest(payload) {
  if (payload.length < 7) {
    throw new Error('Sec-MS-GEC payload must contain at least seven bytes');
  }

  const messageLength = 57 + payload.length;
  const zeroPadding = (((55 - messageLength) % 64) + 64) % 64;
  const tail = new Uint8Array(payload.length - 7 + 1 + zeroPadding + 8);
  tail.set(payload.subarray(7));
  tail[payload.length - 7] = 0x80;

  const tailView = new DataView(tail.buffer);
  const bitLength = messageLength * 8;
  tailView.setUint32(tail.length - 8, Math.floor(bitLength / 2 ** 32));
  tailView.setUint32(tail.length - 4, bitLength >>> 0);

  let state = prefixBlockState(payload);
  for (let offset = 0; offset < tail.length; offset += 64) {
    const words = [];
    for (let index = 0; index < 16; index += 1) {
      words.push(tailView.getUint32(offset + index * 4));
    }
    expandSchedule(words);

    const working = compress(state, words);
    state = state.map((value, index) => (value + working[index]) >>> 0);
  }

  const digest = new Uint8Array(32);
  const digestView = new DataView(digest.buffer);
  state.forEach((value, index) => digestView.setUint32(index * 4, value));
  return digest;
}

function cs64Words(payload) {
  const byteLength = Math.ceil((payload.length + 1) / 8) * 8;
  const bytes = new Uint8Array(byteLength);
  bytes.set(payload, 1);

  const view = new DataView(bytes.buffer);
  const words = [];
  for (let offset = 0; offset < byteLength; offset += 4) {
    words.push(view.getUint32(offset, true));
  }
  return words;
}

function cs64Digest(payload, digest) {
  const digestView = new DataView(
    digest.buffer,
    digest.byteOffset,
    digest.byteLength,
  );
  const keyA = (digestView.getUint32(0, true) | 1) >>> 0;
  const keyB = (digestView.getUint32(4, true) | 1) >>> 0;
  const factors = [
    Math.imul(keyA, CS64_FACTOR) >>> 0,
    Math.imul(keyB, CS64_FACTOR) >>> 0,
  ];

  const terms = CS64_COEFFICIENTS.map(
    ([coefficient], index) => Math.imul(coefficient, factors[index % 2]) >>> 0,
  );
  const offsets = CS64_COEFFICIENTS.map(([, offset]) => offset);
  cs64Words(payload).forEach((word, index) => {
    const even = index % 2 === 0;
    let term = Math.imul(word, even ? keyA : keyB);
    let offset = Math.imul(rol16(word), even ? 0xef0569fb : 0xc31713db);
    if (index === 0) {
      term += Math.imul(CS64_ADJUSTMENT0, factors[0]);
      offset += CS64_ADJUSTMENT1;
    }
    terms.push(term >>> 0);
    offsets.push(offset >>> 0);
  });

  let swapAcc = 0;
  let swapLast = 0;
  let state = 0;
  let acc = 0;
  for (let index = 0; index < terms.length; index += 2) {
    const x = terms[index];
    const y = terms[index + 1];

    let q = Math.imul(rol16((offsets[index] + x) >>> 0), 0x76f50f34) >>> 0;
    swapAcc = (swapAcc + Math.imul(rol16(q), 0xc3efea97) + q) >>> 0;
    q = Math.imul(rol16((offsets[index + 1] + y) >>> 0), 0x1881ce3c) >>> 0;
    swapLast = (Math.imul(rol16(q), 0x35bd1ec9) + q) >>> 0;
    swapAcc = (swapAcc + swapLast) >>> 0;

    state = (Math.imul(state, keyA) + x) >>> 0;
    state = Math.imul(rol16(state), 0xcf98b111) >>> 0;
    state = Math.imul(rol16(state), 0x87085b9f) >>> 0;
    state = Math.imul(rol16(state), 0x12ceb96d) >>> 0;
    state = Math.imul(rol16(state), 0x257e1d83) >>> 0;
    acc = (acc + state) >>> 0;

    let t = (Math.imul(state, keyB) + y) >>> 0;
    t = Math.imul(rol16(t), 0xa27416f5) >>> 0;
    t = Math.imul(rol16(t), 0xd38396ff) >>> 0;
    t = Math.imul(rol16(t), 0x7c932b89) >>> 0;
    state = Math.imul(rol16(t), 0xbfa49f69) >>> 0;
    acc = (acc + state) >>> 0;
  }

  return [(swapLast ^ state) >>> 0, (swapAcc ^ acc) >>> 0];
}

function toHex(bytes) {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function generateSecMsGec(trustedClientToken, unixSeconds = Date.now() / 1000) {
  let ticks = unixSeconds + WIN_EPOCH_SECONDS;
  ticks -= ticks % TOKEN_WINDOW_SECONDS;
  ticks *= 1e7;
  const bytes = new TextEncoder().encode(`${ticks.toFixed(0)}${trustedClientToken}`);
  const digest = sha256Digest(bytes);
  const checksum = new Uint8Array(8);
  const checksumView = new DataView(checksum.buffer);
  cs64Digest(bytes, digest).forEach((word, index) =>
    checksumView.setUint32(index * 4, word, true),
  );
  return `${toHex(checksum)}-${toHex(digest)}`;
}

const READALOUD_BASE =
  'speech.platform.bing.com/consumer/speech/synthesize/readaloud';
const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const SYNTHESIS_URL = `https://${READALOUD_BASE}/edge/v1`;
const CHROMIUM_FULL_VERSION = '143.0.3650.75';
const CHROMIUM_MAJOR_VERSION = CHROMIUM_FULL_VERSION.split('.')[0];
const SEC_MS_GEC_VERSION = `2-${CHROMIUM_FULL_VERSION}`;
const AUDIO_FORMAT = 'audio-24khz-96kbitrate-mono-mp3';

const BASE_HEADERS = {
  'User-Agent': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROMIUM_MAJOR_VERSION}.0.0.0 Safari/537.36 Edg/${CHROMIUM_MAJOR_VERSION}.0.0.0`,
  'Accept-Language': 'en-US,en;q=0.9',
};
const UPGRADE_HEADERS = {
  ...BASE_HEADERS,
  'Accept-Encoding': 'gzip, deflate, br, zstd',
  Pragma: 'no-cache',
  'Cache-Control': 'no-cache',
  'Sec-WebSocket-Version': '13',
  Upgrade: 'websocket',
};

function normalizeVoiceName(voice) {
  const trimmed = voice.trim();
  const providerMatch = /^([a-z]{2,}-[A-Z]{2,})-([^:]+):.+Neural$/.exec(trimmed);
  if (providerMatch) {
    const [, locale, baseName] = providerMatch;
    return normalizeVoiceName(`${locale}-${baseName}Neural`);
  }

  const shortMatch = /^([a-z]{2,})-([A-Z]{2,})-(.+Neural)$/.exec(trimmed);
  if (!shortMatch) return trimmed;

  const [, lang] = shortMatch;
  let [, , region, name] = shortMatch;
  if (name.includes('-')) {
    const [regionSuffix, ...nameParts] = name.split('-');
    region += `-${regionSuffix}`;
    name = nameParts.join('-');
  }
  return `Microsoft Server Speech Text to Speech Voice (${lang}-${region}, ${name})`;
}

function escapeXml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function removeInvalidXmlCharacters(text) {
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, ' ');
}

function makeConnectionId() {
  return crypto.randomUUID().replace(/-/g, '');
}

function makeMuid() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function buildSynthesisUrl(secMsGec, connectionId) {
  const url = new URL(SYNTHESIS_URL);
  url.searchParams.set('TrustedClientToken', TRUSTED_CLIENT_TOKEN);
  url.searchParams.set('Sec-MS-GEC', secMsGec);
  url.searchParams.set('Sec-MS-GEC-Version', SEC_MS_GEC_VERSION);
  url.searchParams.set('ConnectionId', connectionId);
  return url.toString();
}

function timestamp() {
  return new Date().toISOString().replace(/[-:.]/g, '').slice(0, -1);
}

function buildSpeechConfigMessage() {
  return (
    `X-Timestamp:${timestamp()}\r\n` +
    'Content-Type:application/json; charset=utf-8\r\n' +
    'Path:speech.config\r\n\r\n' +
    '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"true"},"outputFormat":"audio-24khz-96kbitrate-mono-mp3"}}}}\r\n'
  );
}

function buildSsmlMessage(requestId, voice, text, lang, rate = 1) {
  const percent = Math.round((rate - 1) * 100);
  const prosodyRate = `${percent >= 0 ? '+' : ''}${percent}%`;
  const ssml =
    "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='" +
    lang +
    "'>" +
    `<voice name='${voice}'><prosody pitch='+0Hz' rate='${prosodyRate}' volume='+0%'>${escapeXml(
      removeInvalidXmlCharacters(text),
    )}</prosody></voice></speak>`;

  return (
    `X-RequestId:${requestId}\r\n` +
    'Content-Type:application/ssml+xml\r\n' +
    `X-Timestamp:${timestamp()}Z\r\n` +
    'Path:ssml\r\n\r\n' +
    ssml
  );
}

function parseTextHeaders(message) {
  const separator = message.indexOf('\r\n\r\n');
  const headerText = separator >= 0 ? message.slice(0, separator) : message;
  const headers = {};
  for (const line of headerText.split('\r\n')) {
    const colonIndex = line.indexOf(':');
    if (colonIndex <= 0) continue;
    headers[line.slice(0, colonIndex)] = line.slice(colonIndex + 1).trim();
  }
  return headers;
}

function parseBinaryAudioFrame(data) {
  if (data.length < 2) throw new Error('binary websocket frame missing header length');
  const headerLength = (data[0] << 8) | data[1];
  if (data.length < 2 + headerLength) throw new Error('binary websocket frame truncated');
  const headerText = new TextDecoder().decode(data.slice(2, 2 + headerLength));
  const headers = {};
  for (const line of headerText.split('\r\n')) {
    const colonIndex = line.indexOf(':');
    if (colonIndex <= 0) continue;
    headers[line.slice(0, colonIndex)] = line.slice(colonIndex + 1).trim();
  }
  return { headers, body: data.slice(2 + headerLength) };
}

function toUint8Array(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    return data.arrayBuffer().then((buffer) => new Uint8Array(buffer));
  }
  return null;
}

function toError(error) {
  if (error instanceof Error) return error;
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return new Error(error.message);
  }
  return new Error(String(error));
}

function createReadableAudioStream(socket, text, voice, lang, requestId, rate) {
  let controllerRef = null;
  let audioReceived = false;
  let settled = false;

  const cleanup = () => {
    socket.removeEventListener('message', onMessage);
    socket.removeEventListener('close', onClose);
    socket.removeEventListener('error', onError);
  };

  const finishWithError = (error) => {
    if (settled) return;
    settled = true;
    cleanup();
    controllerRef?.error(toError(error));
  };

  const finish = () => {
    if (settled) return;
    settled = true;
    cleanup();
    controllerRef?.close();
  };

  const onMessage = (event) => {
    if (settled) return;
    const data = event.data;

    if (typeof data === 'string') {
      const headers = parseTextHeaders(data);
      const path = headers.Path;
      if (path === 'turn.end') {
        try {
          socket.close();
        } catch {
          finish();
        }
        return;
      }
      if (path === 'response' || path === 'turn.start' || path === 'audio.metadata') {
        return;
      }
      finishWithError(new Error(`unexpected websocket text path: ${path}`));
      return;
    }

    const maybeBinary = toUint8Array(data);
    if (!maybeBinary) {
      finishWithError(new Error('unsupported websocket message type'));
      return;
    }

    const handleBinary = (binary) => {
      if (settled) return;
      const { headers, body } = parseBinaryAudioFrame(binary);
      if (headers.Path !== 'audio') {
        throw new Error(`unexpected websocket binary path: ${headers.Path}`);
      }
      if (headers['Content-Type'] !== 'audio/mpeg') {
        if (body.length === 0) return;
        throw new Error(
          `unexpected websocket binary content type: ${headers['Content-Type']}`,
        );
      }
      audioReceived = true;
      controllerRef?.enqueue(body);
    };

    if (maybeBinary instanceof Promise) {
      maybeBinary.then(handleBinary).catch(finishWithError);
      return;
    }
    try {
      handleBinary(maybeBinary);
    } catch (error) {
      finishWithError(error);
    }
  };

  const onClose = () => {
    if (!audioReceived) {
      finishWithError(new Error('no audio received'));
      return;
    }
    finish();
  };

  const onError = (event) => finishWithError(event);

  return new ReadableStream({
    start(controller) {
      controllerRef = controller;
      socket.addEventListener('message', onMessage);
      socket.addEventListener('close', onClose);
      socket.addEventListener('error', onError);
      socket.accept();
      socket.send(buildSpeechConfigMessage());
      socket.send(buildSsmlMessage(requestId, voice, text, lang, rate));
    },
    cancel(reason) {
      cleanup();
      settled = true;
      try {
        socket.close(1000, typeof reason === 'string' ? reason : 'cancelled');
      } catch {
        // ignore close failures during cancellation
      }
    },
  });
}

async function createAudioStream({ text, voice, lang, rate }) {
  const secMsGec = generateSecMsGec(TRUSTED_CLIENT_TOKEN);
  const connectionId = makeConnectionId();
  const websocketUrl = buildSynthesisUrl(secMsGec, connectionId);
  const response = await fetch(websocketUrl, {
    headers: {
      ...UPGRADE_HEADERS,
      Cookie: `muid=${makeMuid()};`,
    },
  });

  if (response.status !== 101 || !response.webSocket) {
    throw new Error(`WebSocket upgrade failed with status ${response.status}`);
  }

  return createReadableAudioStream(
    response.webSocket,
    text,
    normalizeVoiceName(voice),
    lang,
    makeConnectionId(),
    rate,
  );
}

async function fetchWithTimeout(url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function splitTtsText(text, max) {
  const sentences = text.match(/[^.!?…]+[.!?…]*/g) || [text];
  const chunks = [];
  let current = '';
  const push = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
  };

  for (const sentence of sentences) {
    if ((current + ' ' + sentence).trim().length <= max) {
      current = (current + ' ' + sentence).trim();
      continue;
    }
    push();
    if (sentence.trim().length <= max) {
      current = sentence.trim();
      continue;
    }
    for (const word of sentence.split(/\s+/)) {
      if (word.length > max) {
        push();
        for (let offset = 0; offset < word.length; offset += max) {
          chunks.push(word.slice(offset, offset + max));
        }
        continue;
      }
      if ((current + ' ' + word).trim().length > max) push();
      current = (current + ' ' + word).trim();
    }
  }
  push();
  return chunks.filter(Boolean);
}

function readAscii(bytes, offset, length) {
  let value = '';
  for (let index = 0; index < length; index += 1) {
    value += String.fromCharCode(bytes[offset + index]);
  }
  return value;
}

function writeAscii(bytes, offset, value) {
  for (let index = 0; index < value.length; index += 1) {
    bytes[offset + index] = value.charCodeAt(index);
  }
}

function wavPcm(bytes) {
  if (bytes.length < 44 || readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 4) !== 'WAVE') {
    throw new Error('Neural TTS returned invalid WAV audio');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  let format = null;
  let data = null;
  while (offset + 8 <= bytes.length) {
    const chunkId = readAscii(bytes, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkStart = offset + 8;
    if (chunkStart + chunkSize > bytes.length) throw new Error('Neural TTS WAV chunk truncated');
    if (chunkId === 'fmt ' && chunkSize >= 16) {
      format = {
        audioFormat: view.getUint16(chunkStart, true),
        channels: view.getUint16(chunkStart + 2, true),
        sampleRate: view.getUint32(chunkStart + 4, true),
        bitsPerSample: view.getUint16(chunkStart + 14, true),
      };
    } else if (chunkId === 'data') {
      data = bytes.subarray(chunkStart, chunkStart + chunkSize);
    }
    offset = chunkStart + chunkSize + (chunkSize % 2);
  }

  if (!format || !data) throw new Error('Neural TTS WAV is missing format or data');
  if (format.audioFormat !== 1 || format.channels !== 1 || format.bitsPerSample !== 16) {
    throw new Error('Neural TTS returned an unexpected WAV format');
  }
  return { format, data };
}

function mergeWav(parts) {
  const decoded = parts.map(wavPcm);
  const first = decoded[0].format;
  for (const part of decoded) {
    if (
      part.format.channels !== first.channels ||
      part.format.sampleRate !== first.sampleRate ||
      part.format.bitsPerSample !== first.bitsPerSample
    ) {
      throw new Error('Neural TTS returned inconsistent WAV chunks');
    }
  }

  const blockAlign = (first.channels * first.bitsPerSample) / 8;
  // A short gap keeps sentence boundaries audible when a long line is split.
  const silenceBytes = Math.round(first.sampleRate * 0.12) * blockAlign;
  const total = decoded.reduce(
    (sum, part, index) => sum + part.data.length + (index ? silenceBytes : 0),
    0,
  );
  const wav = new Uint8Array(44 + total);
  const view = new DataView(wav.buffer);
  writeAscii(wav, 0, 'RIFF');
  view.setUint32(4, 36 + total, true);
  writeAscii(wav, 8, 'WAVE');
  writeAscii(wav, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, first.channels, true);
  view.setUint32(24, first.sampleRate, true);
  view.setUint32(28, first.sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, first.bitsPerSample, true);
  writeAscii(wav, 36, 'data');
  view.setUint32(40, total, true);

  let offset = 44;
  decoded.forEach((part, index) => {
    if (index) offset += silenceBytes;
    wav.set(part.data, offset);
    offset += part.data.length;
  });
  return wav;
}

function parseGradioEvents(body) {
  const events = [];
  for (const block of body.split(/\r?\n\r?\n/)) {
    if (!block.trim()) continue;
    let event = 'message';
    const dataLines = [];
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

function remainingMs(deadline, label) {
  const remaining = deadline - Date.now();
  if (remaining < 1500) throw new Error(`${label} timed out`);
  return remaining;
}

function gradioAudioUrl(event, host, label) {
  const file = Array.isArray(event.data) ? event.data[0] : null;
  if (!file || typeof file.url !== 'string') throw new Error(`${label} returned no audio file`);
  let audioUrl;
  try {
    audioUrl = new URL(file.url);
  } catch {
    throw new Error(`${label} returned an invalid audio URL`);
  }
  if (audioUrl.hostname !== host) throw new Error(`${label} returned an unexpected audio host`);
  return audioUrl.toString();
}

async function gradioChunk({ text, payload, endpoint, host, label, deadline }) {
  const submit = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': BASE_HEADERS['User-Agent'],
        Origin: `https://${host}`,
        Referer: `https://${host}/`,
      },
      body: JSON.stringify(payload(text)),
    },
    Math.min(15000, remainingMs(deadline, label)),
  );
  if (!submit.ok) throw new Error(`${label} HTTP ${submit.status}`);
  const job = await submit.json();
  if (!job || typeof job.event_id !== 'string' || !job.event_id) {
    throw new Error(`${label} did not return an event id`);
  }

  const poll = await fetchWithTimeout(
    `${endpoint}/${encodeURIComponent(job.event_id)}`,
    {
      headers: {
        Accept: 'text/event-stream',
        'User-Agent': BASE_HEADERS['User-Agent'],
        Origin: `https://${host}`,
        Referer: `https://${host}/`,
      },
    },
    remainingMs(deadline, label),
  );
  if (!poll.ok) throw new Error(`${label} poll HTTP ${poll.status}`);
  const events = parseGradioEvents(await poll.text());
  const complete = events.find((event) => event.event === 'complete');
  if (!complete) {
    const failure = events.find((event) => event.event === 'error');
    throw new Error(
      `${label} did not complete${failure && typeof failure.data === 'string' ? `: ${failure.data}` : ''}`,
    );
  }

  const audio = await fetchWithTimeout(
    gradioAudioUrl(complete, host, label),
    { headers: { 'User-Agent': BASE_HEADERS['User-Agent'] } },
    Math.min(20000, remainingMs(deadline, label)),
  );
  if (!audio.ok) throw new Error(`${label} audio HTTP ${audio.status}`);
  const contentType = audio.headers.get('Content-Type') || '';
  if (contentType.includes('text/html') || contentType.includes('application/json')) {
    throw new Error(`${label} returned ${contentType}`);
  }
  const bytes = new Uint8Array(await audio.arrayBuffer());
  if (bytes.length < 1000) throw new Error(`${label} returned no audio`);
  if (readAscii(bytes, 0, 4) !== 'RIFF') throw new Error(`${label} returned non-WAV audio`);
  return bytes;
}

async function gradioTts({
  text,
  rate,
  endpoint,
  host,
  label,
  maxChars,
  timeoutMs,
  payload,
  provider,
  servedVoice,
  profileId,
  upstream,
  lang,
}) {
  const deadline = Date.now() + timeoutMs;
  const chunks = splitTtsText(text, maxChars);
  if (!chunks.length) throw new Error(`${label} received no text`);
  const parts = [];
  for (const chunk of chunks) {
    parts.push(
      await gradioChunk({
        text: chunk,
        payload: (value) => payload(value, rate),
        endpoint,
        host,
        label,
        deadline,
      }),
    );
  }
  const audio = parts.length === 1 ? parts[0] : mergeWav(parts);
  return new Response(audio, {
    status: 200,
    headers: {
      'Content-Type': 'audio/wav',
      'Cache-Control': 'public, max-age=86400',
      'X-TTS-Provider': provider,
      'X-TTS-Voice': servedVoice,
      ...(profileId ? { 'X-TTS-Profile': profileId } : {}),
      'X-TTS-Lang': lang,
      'X-TTS-Chars': String(text.length),
      'X-TTS-Chunks': String(parts.length),
      'X-TTS-Upstream': upstream,
    },
  });
}

function kokoroTts({ text, rate, profile, profileId, timeoutMs = KOKORO_TIMEOUT_MS }) {
  return gradioTts({
    text,
    rate,
    endpoint: `https://${profile.host}/gradio_api/call/${profile.endpoint}`,
    host: profile.host,
    label: profile.label,
    maxChars: profile.maxChars,
    timeoutMs,
    payload: profile.payload,
    provider: profile.provider,
    servedVoice: profile.servedVoice,
    profileId,
    upstream: profile.upstream,
    lang: profile.lang,
  });
}

async function googleTts({ text, lang, rate }) {
  const prefix = lang.slice(0, 2);
  if (!['fr', 'en', 'it', 'de', 'es'].includes(prefix)) {
    throw new Error('unsupported Google TTS language');
  }
  const chunks = splitTtsText(text, 170);
  const parts = [];

  for (const chunk of chunks) {
    const url =
      'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=' +
      prefix +
      '&ttsspeed=' +
      rate +
      '&q=' +
      encodeURIComponent(chunk);
    const response = await fetchWithTimeout(
      url,
      {
        headers: {
          'User-Agent': BASE_HEADERS['User-Agent'],
          'Accept-Language': `${lang},${prefix};q=0.9,en;q=0.8`,
          Referer: 'https://translate.google.com/',
        },
      },
      12000,
    );
    if (!response.ok) throw new Error(`Google TTS HTTP ${response.status}`);
    const contentType = response.headers.get('Content-Type') || '';
    if (!contentType.includes('audio')) throw new Error(`Google TTS returned ${contentType}`);
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength < 500) throw new Error('Google TTS returned no audio');
    parts.push(new Uint8Array(buffer));
  }

  if (!parts.length) throw new Error('Google TTS returned no audio');
  const length = parts.reduce((total, part) => total + part.length, 0);
  const merged = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    merged.set(part, offset);
    offset += part.length;
  }

  return new Response(merged, {
    status: 200,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Cache-Control': 'public, max-age=86400',
      'X-TTS-Provider': 'google-translate',
      'X-TTS-Voice': `${lang}-google`,
      'X-TTS-Lang': lang,
      'X-TTS-Chars': String(text.length),
      'X-TTS-Upstream': 'https://translate.google.com/translate_tts',
    },
  });
}

async function edgeWithVoiceFallback({ text, voice, rate }) {
  const locale = voiceLocale(voice);
  const backup = DEFAULT_VOICE_BY_LOCALE[locale] || ARIA_VOICE;
  try {
    return await edgeTts({ text, voice, lang: locale, rate });
  } catch (error) {
    if (voice === backup) throw error;
    console.error(JSON.stringify({ event: 'edge_voice_failed', voice, backup, error: String(error) }));
    return edgeTts({ text, voice: backup, lang: voiceLocale(backup), rate });
  }
}

async function edgeTts({ text, voice, lang, rate }) {
  const stream = await createAudioStream({ text, voice, lang, rate });
  // Consume the socket before replying: once a 200 is returned, a mid-stream
  // Edge failure can no longer fall back to Google, leaving the client with an
  // apparently valid but empty audio response.
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.length) {
      chunks.push(value);
      total += value.length;
    }
  }
  if (total < 500) throw new Error('Edge TTS returned no audio');
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return new Response(merged, {
    status: 200,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Cache-Control': 'public, max-age=86400',
      'X-TTS-Provider': 'microsoft-edge-neural',
      'X-TTS-Voice': voice,
      'X-TTS-Lang': lang,
      'X-TTS-Chars': String(text.length),
      'X-TTS-Upstream': 'microsoft-edge-read-aloud',
    },
  });
}

function voiceConfig() {
  const profile = KOKORO_PROFILES['kokoro-fr'];
  return new Response(
    JSON.stringify({
      endpoint: `https://${profile.host}/gradio_api/call/${profile.endpoint}`,
      voice: profile.servedVoice,
      provider: 'kokoro-fr-space-direct',
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    },
  );
}

// Free chat chain. Pollinations keeps its keyless lane (one reply every 45 s
// per egress IP); Workers AI adds an account-scoped lane (10,000 Neurons/day,
// no key) whenever the AI binding exists; BlockRun is the keyless last resort
// (free models, per-IP limit). A provider that answers instantly with an empty
// or quota-refused reply falls through to the next one. Only a fully failed
// chain becomes a 200 fallback marker, which the client turns into a local
// answer and retries after its cooldown.
const CHAT_DEADLINE_MS = 19000;
const WORKERS_AI_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const BLOCKRUN_MODELS = ['nvidia/mistral-nemotron', 'poolside/laguna-xs-2.1'];
// The per-provider caps sum to CHAT_DEADLINE_MS: an early provider that stalls
// for its whole slice still leaves a reserved slice for every later one.
const CHAT_PROVIDERS = [
  { id: 'pollinations', model: 'openai-fast', timeoutMs: 6000 },
  { id: 'workers-ai', model: WORKERS_AI_MODEL, timeoutMs: 8000 },
  { id: 'blockrun', model: BLOCKRUN_MODELS[0], timeoutMs: 5000 },
];

function aiConfig() {
  return new Response(
    JSON.stringify({
      version: 1,
      models: AI_MODELS,
      providers: CHAT_PROVIDERS.map((provider) => provider.id),
      defaults: AI_TEXT_DEFAULTS,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    },
  );
}

function withTimeout(promise, ms, label) {
  // The losing promise keeps running; swallow its late rejection so a timed
  // out provider cannot surface as an unhandled rejection in the isolate.
  promise.catch(() => {});
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function fetchTextWithTimeout(url, options, ms, label) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    // Read the body under the same signal: a provider that sends headers and
    // then stalls must not hold the chain past its per-provider budget.
    const text = await response.text();
    return { response, text };
  } catch (error) {
    if (controller.signal.aborted) throw new Error(`${label} timed out`);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function messageText(value) {
  if (typeof value === 'string') return value.trim();
  if (!Array.isArray(value)) return '';
  return value
    .map((part) => {
      if (typeof part === 'string') return part;
      return part && typeof part.text === 'string' ? part.text : '';
    })
    .join(' ')
    .trim();
}

function completionContent(text) {
  try {
    const data = JSON.parse(text);
    return messageText(data?.choices?.[0]?.message?.content);
  } catch {
    return '';
  }
}

async function pollinationsChat(payload, env, timeoutMs) {
  const { response, text } = await fetchTextWithTimeout(
    'https://text.pollinations.ai/openai',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': BASE_HEADERS['User-Agent'],
        ...(env?.POLLINATIONS_TOKEN
          ? { Authorization: `Bearer ${env.POLLINATIONS_TOKEN}` }
          : {}),
      },
      body: JSON.stringify(payload),
    },
    timeoutMs,
    'Pollinations',
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const content = completionContent(text);
  if (!content) throw new Error('empty reply');
  return content;
}

async function workersAiChat(payload, env, timeoutMs) {
  if (!env?.AI || typeof env.AI.run !== 'function') {
    throw new Error('AI binding unavailable');
  }
  const result = await withTimeout(
    env.AI.run(WORKERS_AI_MODEL, {
      messages: payload.messages,
      max_tokens: payload.max_tokens,
      temperature: payload.temperature,
    }),
    timeoutMs,
    'Workers AI',
  );
  const content =
    messageText(result?.response) || messageText(result?.choices?.[0]?.message?.content);
  if (!content) throw new Error('empty reply');
  return content;
}

async function blockrunModelChat(model, payload, timeoutMs) {
  const { response, text } = await fetchTextWithTimeout(
    'https://blockrun.ai/api/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': BASE_HEADERS['User-Agent'],
      },
      body: JSON.stringify({
        model,
        messages: payload.messages,
        temperature: payload.temperature,
        // Free BlockRun models run in thinking mode by default and can spend
        // the whole budget before writing; keep a floor above the app's 80-320.
        max_tokens: Math.max(payload.max_tokens, 240),
        reasoning: { enabled: false },
      }),
    },
    timeoutMs,
    `BlockRun ${model}`,
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const content = completionContent(text);
  if (!content) throw new Error('empty reply');
  return { content, model, maxTokens: Math.max(payload.max_tokens, 240) };
}

async function blockrunChat(payload, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastError = new Error('BlockRun unavailable');
  for (const model of BLOCKRUN_MODELS) {
    // 3 s per model: a stalled first model cannot eat the whole 5 s lane and
    // make the second one unreachable.
    const budget = Math.min(3000, deadline - Date.now());
    if (budget < 1500) break;
    try {
      return await blockrunModelChat(model, payload, budget);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

async function runChatProvider(provider, payload, env, timeoutMs) {
  if (provider.id === 'pollinations') {
    return {
      content: await pollinationsChat(payload, env, timeoutMs),
      model: provider.model,
      maxTokens: payload.max_tokens,
    };
  }
  if (provider.id === 'workers-ai') {
    return {
      content: await workersAiChat(payload, env, timeoutMs),
      model: provider.model,
      maxTokens: payload.max_tokens,
    };
  }
  return blockrunChat(payload, timeoutMs);
}

function activeChatProviders(env) {
  // Reversible incident drill: a comma-separated deny-list, unset in normal
  // operation. Unknown ids are ignored; disabling every provider falls back to
  // the default chain so a typo cannot take chat down.
  const raw = typeof env?.CHAT_DISABLED_PROVIDERS === 'string' ? env.CHAT_DISABLED_PROVIDERS : '';
  const disabled = new Set(
    raw
      .split(',')
      .map((id) => id.trim().toLowerCase())
      .filter(Boolean),
  );
  const active = CHAT_PROVIDERS.filter((provider) => !disabled.has(provider.id));
  return active.length ? active : CHAT_PROVIDERS;
}

function chatCompletionResponse(result, provider, payload) {
  return new Response(
    JSON.stringify({
      id: `chatcmpl-${crypto.randomUUID()}`,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: result.model,
      provider: provider.id,
      choices: [
        { index: 0, message: { role: 'assistant', content: result.content }, finish_reason: 'stop' },
      ],
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Chat-Provider': provider.id,
        'X-Chat-Model': result.model,
        'X-Chat-Tokens': String(result.maxTokens),
        'X-Chat-Messages': String(payload.messages.length),
      },
    },
  );
}

async function chat(request, env) {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
  }
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) {
    return new Response('Forbidden', { status: 403 });
  }
  const retryAfter = chatRateLimit(request);
  if (retryAfter) {
    return new Response('Too many requests', {
      status: 429,
      headers: { 'Retry-After': String(retryAfter), 'Cache-Control': 'no-store' },
    });
  }
  const declared = Number(request.headers.get('Content-Length') || '0');
  if (declared > 20000) return new Response('Chat payload too large', { status: 413 });
  const rawBody = await request.text();
  if (!rawBody || rawBody.length > 20000) return new Response('Invalid chat payload', { status: 400 });

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response('Invalid chat JSON', { status: 400 });
  }
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.messages)) {
    return new Response('Invalid chat messages', { status: 400 });
  }
  if (typeof payload.model !== 'string' || !AI_MODELS.includes(payload.model)) {
    return new Response('Model not allowed', { status: 400 });
  }
  const clampNumber = (value, fallback, min, max) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  payload.temperature = clampNumber(payload.temperature, 0.7, 0, 1);
  payload.max_tokens = Math.round(clampNumber(payload.max_tokens, 200, 80, 320));
  const cleanMessages = payload.messages
    .filter((message) => message && typeof message === 'object' && typeof message.content === 'string')
    .map((message) => ({
      role:
        message.role === 'system' ? 'system' : message.role === 'assistant' ? 'assistant' : 'user',
      content: message.content.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 4000),
    }));
  const systemMessages = cleanMessages.filter((message) => message.role === 'system').slice(0, 1);
  const chatMessages = cleanMessages.filter((message) => message.role !== 'system').slice(-12);
  payload.messages = [...systemMessages, ...chatMessages];
  if (!payload.messages.length) return new Response('No usable chat messages', { status: 400 });
  const body = JSON.stringify(payload);
  if (body.length > 20000) return new Response('Chat payload too large', { status: 413 });

  const fallback = (reason) =>
    new Response(JSON.stringify({ fallback: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Chat-Fallback': String(reason),
      },
    });

  const deadline = Date.now() + CHAT_DEADLINE_MS;
  const failures = [];

  for (const provider of activeChatProviders(env)) {
    const budget = Math.min(provider.timeoutMs, deadline - Date.now());
    if (budget < 1500) {
      failures.push(`${provider.id}: deadline exhausted`);
      continue;
    }
    try {
      const result = await runChatProvider(provider, payload, env, budget);
      return chatCompletionResponse(result, provider, payload);
    } catch (error) {
      failures.push(
        `${provider.id}: ${error instanceof Error ? error.message : String(error)}`,
      );
      console.error(
        JSON.stringify({ event: 'chat_provider_failed', provider: provider.id, error: String(error) }),
      );
    }
  }

  console.error(JSON.stringify({ event: 'chat_all_providers_failed', failures }));
  return fallback('unavailable');
}

async function tts(request) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) {
    return new Response('Forbidden', { status: 403 });
  }
  const retryAfter = ttsRateLimit(request);
  if (retryAfter) {
    return new Response('Too many TTS requests', {
      status: 429,
      headers: {
        'Retry-After': String(retryAfter),
        'Cache-Control': 'no-store',
      },
    });
  }

  const url = new URL(request.url);
  const text = (url.searchParams.get('q') || '').trim();
  const voice = url.searchParams.get('voice') || ARIA_VOICE;
  const requestedRate = Number(url.searchParams.get('rate') || '1');
  const rate = Number.isFinite(requestedRate)
    ? Math.min(1.3, Math.max(0.7, requestedRate))
    : 1;
  const lang = voiceLocale(voice);

  if (!text || text.length > TTS_MAX) {
    return new Response('Invalid TTS text', { status: 400 });
  }
  if (!SUPPORTED_LOCALES.has(lang) || !ALLOWED_VOICES.has(voice)) {
    return new Response('Unsupported voice or language', { status: 400 });
  }

  const failures = [];
  const kokoroProfile = KOKORO_PROFILES[voice];
  const wantsNeural = Boolean(kokoroProfile);
  const deadline = Date.now() + TTS_DEADLINE_MS;
  // Kokoro is the narrator. Edge keeps the selected previous voice when the
  // Space is cold, then Google is the last network resort.
  // Callers with no voice preference keep the old low-latency Google order.
  const providers = wantsNeural
    ? ['kokoro', 'edge', 'google']
    : url.searchParams.has('voice')
      ? ['edge', 'google']
      : ['google', 'edge'];

  for (const provider of providers) {
    const remaining = deadline - Date.now();
    if (remaining < 1500) {
      failures.push(`${provider}: deadline exhausted`);
      break;
    }
    try {
      if (provider === 'kokoro') {
        return await kokoroTts({
          text,
          rate,
          profile: kokoroProfile,
          profileId: voice,
          timeoutMs: Math.min(KOKORO_TIMEOUT_MS, remaining),
        });
      }
      if (provider === 'google') return await googleTts({ text, lang, rate });
      return await edgeWithVoiceFallback({
        text,
        voice: wantsNeural ? DEFAULT_VOICE_BY_LOCALE[kokoroProfile.lang] : voice,
        rate,
      });
    } catch (error) {
      failures.push(`${provider}: ${error instanceof Error ? error.message : String(error)}`);
      console.error(JSON.stringify({ event: 'tts_provider_failed', provider, error: String(error) }));
    }
  }

  console.error(JSON.stringify({ event: 'tts_all_providers_failed', chain: providers, failures }));
  return new Response('TTS unavailable', {
    status: 502,
    headers: {
      'X-TTS-Chain': `${providers.join(',')}`,
      'Cache-Control': 'no-store',
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/tts') {
      return tts(request);
    }
    if (url.pathname === '/api/chat') {
      return chat(request, env);
    }
    if (url.pathname === '/api/voice-config') {
      return voiceConfig();
    }
    if (url.pathname === '/api/ai-config') {
      return aiConfig();
    }
    if (!env.ASSETS) {
      return new Response('Assets binding unavailable', { status: 500 });
    }
    return env.ASSETS.fetch(request);
  },
};
