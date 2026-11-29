import { applyProfile, normalizeTextSettings } from '../src/game/assistantConfig';
import { askAria, localAnswer } from '../src/game/assistant';
import { startGame } from '../src/game/engine';

let failures = 0;
function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error('FAIL:', msg);
    failures++;
  } else console.log('OK:', msg);
}

const s = startGame(42);
const short = normalizeTextSettings({ maxWords: 20, detail: 'bref' });
const answer = localAnswer('Quel est le statut ?', s, short);
assert(answer.split(/\s+/).length <= 21, 'local answer respects maxWords');
assert(answer.length > 0, 'local answer is not empty');
const minWords = normalizeTextSettings({ maxWords: 1 }).maxWords;
assert(
  localAnswer('merci', s, normalizeTextSettings({ maxWords: 1 })).split(/\s+/).length <= minWords + 1,
  'thanks respects the clamped maxWords',
);
assert(
  localAnswer('bonjour', s, normalizeTextSettings({ maxWords: 1 })).split(/\s+/).length <= minWords + 1,
  'greeting respects the clamped maxWords',
);

const brief = localAnswer('Quel est le statut ?', s, normalizeTextSettings({ detail: 'bref' }));
const detailed = localAnswer('Quel est le statut ?', s, normalizeTextSettings({ detail: 'detailler' }));
assert(brief.length <= detailed.length, 'detail level changes local output');

const first = localAnswer('Énergie ?', s, applyProfile('technicien'));
const second = localAnswer('Énergie ?', s, applyProfile('technicien'));
assert(first === second, 'local answer is deterministic for a given profile');

const calm = localAnswer('Bonjour', s, normalizeTextSettings({ tone: 'calme' }));
const playful = localAnswer('Bonjour', s, normalizeTextSettings({ tone: 'joueur' }));
assert(typeof calm === 'string' && typeof playful === 'string', 'all tones produce text');

const originalFetch = globalThis.fetch;
let fetchCalls = 0;
let dailyError = '';
globalThis.fetch = (() => {
  fetchCalls += 1;
  return Promise.reject(new Error('offline'));
}) as typeof fetch;
try {
  await askAria([], { ...s, daily: 'daily-42' } as typeof s, 'fr', normalizeTextSettings(null));
} catch (error) {
  dailyError = error instanceof Error ? error.message : '';
} finally {
  globalThis.fetch = originalFetch;
}
assert(dailyError === 'AI disabled', 'daily rejection names the disabled AI guard');
assert(fetchCalls === 0, 'daily challenge never reaches fetch');

console.log(failures === 0 ? '\nASSISTANT TEXT OK' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
