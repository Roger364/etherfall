import {
  applyProfile,
  DEFAULT_TEXT_SETTINGS,
  effectiveTextSettings,
  normalizeTextSettings,
} from '../src/game/assistantConfig';

let failures = 0;
function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error('FAIL:', msg);
    failures++;
  } else console.log('OK:', msg);
}

const defaults = normalizeTextSettings(null);
assert(defaults.version === 1, 'config version');
assert(defaults.tone === 'calme' && defaults.profile === 'conseiller', 'config defaults');
assert(defaults.maxWords === DEFAULT_TEXT_SETTINGS.maxWords, 'config default word cap');

const clamped = normalizeTextSettings({
  maxWords: 999,
  maxTokens: 1,
  temperature: 5,
  historyDepth: -2,
  tone: 'inconnu',
  style: 'inconnu',
  detail: 'inconnu',
  language: 'zz',
});
assert(clamped.maxWords === 120, 'config clamps maxWords');
assert(clamped.maxTokens === 80, 'config clamps maxTokens');
assert(clamped.temperature === 1, 'config clamps temperature');
assert(clamped.historyDepth === 0, 'config clamps historyDepth');
assert(
  clamped.tone === 'calme' && clamped.style === 'tactique' && clamped.detail === 'standard',
  'config rejects unknown enums',
);
assert(clamped.language === 'auto', 'config rejects unknown language');

const technician = applyProfile('technicien');
assert(technician.style === 'technique' && technician.detail === 'detailler', 'technician profile');
assert(technician.maxWords === 110 && technician.temperature === 0.35, 'technician values');

assert(
  normalizeTextSettings({ modelProfile: 'gpt-whatever' }).modelProfile === 'openai-fast',
  'model profile cannot be overridden',
);
assert(
  normalizeTextSettings({ enabled: 'yes', loreStrict: 0 }).loreStrict === true,
  'invalid booleans fall back',
);

const dailySettings = effectiveTextSettings({ daily: 'daily-42' }, technician);
assert(dailySettings.enabled === false, 'daily settings disable the AI call');
assert(
  dailySettings.maxWords === DEFAULT_TEXT_SETTINGS.maxWords && dailySettings.tone === 'calme',
  'daily local answers ignore player profile',
);
assert(
  effectiveTextSettings({ daily: null }, technician).maxWords === 110,
  'normal runs keep the player profile',
);

console.log(failures === 0 ? '\nASSISTANT CONFIG OK' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
