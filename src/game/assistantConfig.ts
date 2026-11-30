import type { Lang } from './i18n';

export type AriaTone = 'calme' | 'chaleureux' | 'strict' | 'joueur';
export type AriaStyle = 'tactique' | 'narratif' | 'technique';
export type AriaDetail = 'bref' | 'standard' | 'detailler';
export type AriaProfile = 'conseiller' | 'narrateur' | 'technicien' | 'personnalise';

export interface AriaTextSettings {
  version: 1;
  enabled: boolean;
  profile: AriaProfile;
  tone: AriaTone;
  style: AriaStyle;
  detail: AriaDetail;
  language: 'auto' | Lang;
  maxSentences: number;
  maxWords: number;
  maxTokens: number;
  temperature: number;
  historyDepth: number;
  loreStrict: boolean;
  offline: 'local' | 'silencieux';
  retryMs: number;
  modelProfile: 'openai-fast';
}

export const TEXT_STORAGE_KEY = 'aetherfall.aria.text.settings';
export const TEXT_SETTINGS_VERSION = 1;
export const MODEL_ALLOWLIST = ['openai-fast'] as const;

export const DEFAULT_TEXT_SETTINGS: AriaTextSettings = {
  version: TEXT_SETTINGS_VERSION,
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
  retryMs: 50_000,
  modelProfile: 'openai-fast',
};

export const TEXT_PROFILES: Record<AriaProfile, Partial<AriaTextSettings>> = {
  conseiller: {
    tone: 'calme',
    style: 'tactique',
    detail: 'standard',
    maxSentences: 3,
    maxWords: 60,
    temperature: 0.7,
  },
  narrateur: {
    tone: 'chaleureux',
    style: 'narratif',
    detail: 'standard',
    maxSentences: 4,
    maxWords: 80,
    temperature: 0.85,
  },
  technicien: {
    tone: 'strict',
    style: 'technique',
    detail: 'detailler',
    maxSentences: 5,
    maxWords: 110,
    maxTokens: 280,
    temperature: 0.35,
  },
  personnalise: {},
};

const TONES: AriaTone[] = ['calme', 'chaleureux', 'strict', 'joueur'];
const STYLES: AriaStyle[] = ['tactique', 'narratif', 'technique'];
const DETAILS: AriaDetail[] = ['bref', 'standard', 'detailler'];
const LANGUAGES: Array<'auto' | Lang> = ['auto', 'fr', 'en', 'it', 'de', 'es'];

const int = (value: unknown, fallback: number, min: number, max: number) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};

const bool = (value: unknown, fallback: boolean) =>
  typeof value === 'boolean' ? value : fallback;

const oneOf = <T>(value: unknown, values: readonly T[], fallback: T): T =>
  values.includes(value as T) ? (value as T) : fallback;

/** Pure validator shared by the client, the tests and the prompt builder. */
export function normalizeTextSettings(raw: unknown): AriaTextSettings {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const profile = oneOf(source.profile, Object.keys(TEXT_PROFILES) as AriaProfile[], 'conseiller');
  const preset = TEXT_PROFILES[profile];
  const pick = <K extends keyof AriaTextSettings>(key: K): AriaTextSettings[K] =>
    (source[key] ?? preset[key] ?? DEFAULT_TEXT_SETTINGS[key]) as AriaTextSettings[K];

  return {
    version: TEXT_SETTINGS_VERSION,
    enabled: bool(pick('enabled'), DEFAULT_TEXT_SETTINGS.enabled),
    profile,
    tone: oneOf(pick('tone'), TONES, DEFAULT_TEXT_SETTINGS.tone),
    style: oneOf(pick('style'), STYLES, DEFAULT_TEXT_SETTINGS.style),
    detail: oneOf(pick('detail'), DETAILS, DEFAULT_TEXT_SETTINGS.detail),
    language: oneOf(pick('language'), LANGUAGES, DEFAULT_TEXT_SETTINGS.language),
    maxSentences: int(source.maxSentences ?? preset.maxSentences, DEFAULT_TEXT_SETTINGS.maxSentences, 1, 6),
    maxWords: int(source.maxWords ?? preset.maxWords, DEFAULT_TEXT_SETTINGS.maxWords, 20, 120),
    maxTokens: int(source.maxTokens ?? preset.maxTokens, DEFAULT_TEXT_SETTINGS.maxTokens, 80, 320),
    temperature: (() => {
      const n = Number(source.temperature ?? preset.temperature ?? DEFAULT_TEXT_SETTINGS.temperature);
      return Number.isFinite(n) ? Math.min(1, Math.max(0, Math.round(n * 100) / 100)) : 0.7;
    })(),
    historyDepth: int(source.historyDepth, DEFAULT_TEXT_SETTINGS.historyDepth, 0, 12),
    loreStrict: bool(pick('loreStrict'), DEFAULT_TEXT_SETTINGS.loreStrict),
    offline: oneOf(pick('offline'), ['local', 'silencieux'] as const, DEFAULT_TEXT_SETTINGS.offline),
    retryMs: int(source.retryMs, DEFAULT_TEXT_SETTINGS.retryMs, 0, 600_000),
    modelProfile: 'openai-fast',
  };
}

export function applyProfile(profile: AriaProfile): AriaTextSettings {
  return normalizeTextSettings({ ...DEFAULT_TEXT_SETTINGS, ...TEXT_PROFILES[profile], profile });
}

/** Daily challenges must produce the same local answer for every player. */
export function effectiveTextSettings(
  state: { daily?: string | null },
  settings: AriaTextSettings,
): AriaTextSettings {
  return state.daily ? { ...normalizeTextSettings(null), enabled: false } : settings;
}

export function loadTextSettings(): AriaTextSettings {
  try {
    const raw = localStorage.getItem(TEXT_STORAGE_KEY);
    return normalizeTextSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizeTextSettings(null);
  }
}

export function saveTextSettings(settings: AriaTextSettings): void {
  try {
    localStorage.setItem(TEXT_STORAGE_KEY, JSON.stringify(normalizeTextSettings(settings)));
  } catch {
    /* preference only — the assistant keeps working without storage */
  }
}
