/**
 * ARIA's voice preferences.
 *
 * Kokoro runs on keyless public Hugging Face Spaces: native French, English,
 * Italian and Spanish checkpoints, plus experimental multilingual packs for
 * French and German. The default French voice is Edge's neural Denise, served
 * by the Worker in one to four seconds; the optional Kokoro narrator (Élodie) is
 * fetched directly by the browser and starts slowly because its Space runs on
 * CPU. Edge voices also cover regional accents in the five site languages.
 */

import type { Lang } from './i18n';

export type VoiceRegion =
  | 'fr'
  | 'be'
  | 'ca'
  | 'ch'
  | 'us'
  | 'gb'
  | 'au'
  | 'ie'
  | 'in'
  | 'it'
  | 'de'
  | 'at'
  | 'es'
  | 'mx'
  | 'ar'
  | 'co'
  | 'cl'
  | 'pe';

export interface VoiceOption {
  id: string;
  label: string;
  voice: string;
  lang: Lang;
  gender: 'f' | 'm';
  region: VoiceRegion;
  provider?: string;
  isDefault?: boolean;
  experimental?: boolean;
}

export interface VoiceSettings {
  voiceId: string;
  speed: number;
}

export const DEFAULT_EDGE_VOICE = 'fr-FR-DeniseNeural';

function kokoro(
  id: string,
  label: string,
  voice: string,
  lang: Lang,
  gender: 'f' | 'm',
  region: VoiceRegion,
  provider: string,
  isDefault = false,
  experimental = false,
): VoiceOption {
  return { id, label, voice, lang, gender, region, provider, isDefault, experimental };
}

function edge(
  id: string,
  label: string,
  voice: string,
  lang: Lang,
  gender: 'f' | 'm',
  region: VoiceRegion,
  isDefault = false,
): VoiceOption {
  return { id, label, voice, lang, gender, region, isDefault };
}

export const VOICE_GROUPS: Record<Lang, VoiceOption[]> = {
  fr: [
    kokoro(
      'kokoro-fr',
      'Élodie — Kokoro · français naturel (démarrage lent)',
      'kokoro-fr',
      'fr',
      'f',
      'fr',
      'kokoro-fr-space',
    ),
    kokoro(
      'kokoro-fr-heart',
      'Ava — Kokoro · français, accent US',
      'kokoro-fr-heart',
      'fr',
      'f',
      'us',
      'kokoro-multi-space',
      false,
      true,
    ),
    kokoro(
      'kokoro-fr-emma',
      'Emma — Kokoro · français, accent UK',
      'kokoro-fr-emma',
      'fr',
      'f',
      'gb',
      'kokoro-multi-space',
      false,
      true,
    ),
    edge(
      'edge-denise',
      'Denise — Edge · français naturel (rapide)',
      'fr-FR-DeniseNeural',
      'fr',
      'f',
      'fr',
      true,
    ),
    edge(
      'edge-vivienne',
      'Vivienne — Edge · fr-FR-VivienneMultilingualNeural',
      'fr-FR-VivienneMultilingualNeural',
      'fr',
      'f',
      'fr',
    ),
    edge('edge-eloise', 'Éloïse — Edge · fr-FR-EloiseNeural', 'fr-FR-EloiseNeural', 'fr', 'f', 'fr'),
    edge('edge-henri', 'Henri — Edge · fr-FR-HenriNeural', 'fr-FR-HenriNeural', 'fr', 'm', 'fr'),
    edge(
      'edge-remy',
      'Rémy — Edge · fr-FR-RemyMultilingualNeural',
      'fr-FR-RemyMultilingualNeural',
      'fr',
      'm',
      'fr',
    ),
    edge(
      'edge-charline',
      'Charline — Edge · fr-BE-CharlineNeural',
      'fr-BE-CharlineNeural',
      'fr',
      'f',
      'be',
    ),
    edge('edge-gerard', 'Gérard — Edge · fr-BE-GerardNeural', 'fr-BE-GerardNeural', 'fr', 'm', 'be'),
    edge('edge-sylvie', 'Sylvie — Edge · fr-CA-SylvieNeural', 'fr-CA-SylvieNeural', 'fr', 'f', 'ca'),
    edge(
      'edge-antoine',
      'Antoine — Edge · fr-CA-AntoineNeural',
      'fr-CA-AntoineNeural',
      'fr',
      'm',
      'ca',
    ),
    edge('edge-jean', 'Jean — Edge · fr-CA-JeanNeural', 'fr-CA-JeanNeural', 'fr', 'm', 'ca'),
    edge(
      'edge-thierry',
      'Thierry — Edge · fr-CA-ThierryNeural',
      'fr-CA-ThierryNeural',
      'fr',
      'm',
      'ca',
    ),
    edge('edge-ariane', 'Ariane — Edge · fr-CH-ArianeNeural', 'fr-CH-ArianeNeural', 'fr', 'f', 'ch'),
    edge(
      'edge-fabrice',
      'Fabrice — Edge · fr-CH-FabriceNeural',
      'fr-CH-FabriceNeural',
      'fr',
      'm',
      'ch',
    ),
  ],
  en: [
    kokoro(
      'kokoro-en-heart',
      'Heart — Kokoro · anglais US',
      'kokoro-en-heart',
      'en',
      'f',
      'us',
      'kokoro-en-space',
    ),
    kokoro(
      'kokoro-en-bella',
      'Bella — Kokoro · anglais US',
      'kokoro-en-bella',
      'en',
      'f',
      'us',
      'kokoro-en-space',
    ),
    kokoro(
      'kokoro-en-nicole',
      'Nicole — Kokoro · anglais US',
      'kokoro-en-nicole',
      'en',
      'f',
      'us',
      'kokoro-en-space',
    ),
    kokoro(
      'kokoro-en-sarah',
      'Sarah — Kokoro · anglais US',
      'kokoro-en-sarah',
      'en',
      'f',
      'us',
      'kokoro-en-space',
    ),
    kokoro(
      'kokoro-en-nova',
      'Nova — Kokoro · anglais US',
      'kokoro-en-nova',
      'en',
      'f',
      'us',
      'kokoro-en-space',
    ),
    kokoro(
      'kokoro-en-michael',
      'Michael — Kokoro · anglais US',
      'kokoro-en-michael',
      'en',
      'm',
      'us',
      'kokoro-en-space',
    ),
    kokoro(
      'kokoro-en-fenrir',
      'Fenrir — Kokoro · anglais US',
      'kokoro-en-fenrir',
      'en',
      'm',
      'us',
      'kokoro-en-space',
    ),
    kokoro(
      'kokoro-en-onyx',
      'Onyx — Kokoro · anglais US',
      'kokoro-en-onyx',
      'en',
      'm',
      'us',
      'kokoro-en-space',
    ),
    kokoro(
      'kokoro-en-emma',
      'Emma — Kokoro · anglais UK',
      'kokoro-en-emma',
      'en',
      'f',
      'gb',
      'kokoro-en-space',
    ),
    kokoro(
      'kokoro-en-isabella',
      'Isabella — Kokoro · anglais UK',
      'kokoro-en-isabella',
      'en',
      'f',
      'gb',
      'kokoro-en-space',
    ),
    kokoro(
      'kokoro-en-george',
      'George — Kokoro · anglais UK',
      'kokoro-en-george',
      'en',
      'm',
      'gb',
      'kokoro-en-space',
    ),
    kokoro(
      'kokoro-en-daniel',
      'Daniel — Kokoro · anglais UK',
      'kokoro-en-daniel',
      'en',
      'm',
      'gb',
      'kokoro-en-space',
    ),
    edge('edge-ava', 'Ava — Edge · en-US-AvaNeural', 'en-US-AvaNeural', 'en', 'f', 'us', true),
    edge('edge-andrew', 'Andrew — Edge · en-US-AndrewNeural', 'en-US-AndrewNeural', 'en', 'm', 'us'),
    edge('edge-emma', 'Emma — Edge · en-US-EmmaNeural', 'en-US-EmmaNeural', 'en', 'f', 'us'),
    edge('edge-brian', 'Brian — Edge · en-US-BrianNeural', 'en-US-BrianNeural', 'en', 'm', 'us'),
    edge('edge-ana', 'Ana — Edge · en-US-AnaNeural', 'en-US-AnaNeural', 'en', 'f', 'us'),
    edge('edge-aria', 'Aria — Edge · en-US-AriaNeural', 'en-US-AriaNeural', 'en', 'f', 'us'),
    edge(
      'edge-ava-multi',
      'Ava — Edge · en-US-AvaMultilingualNeural',
      'en-US-AvaMultilingualNeural',
      'en',
      'f',
      'us',
    ),
    edge(
      'edge-brian-multi',
      'Brian — Edge · en-US-BrianMultilingualNeural',
      'en-US-BrianMultilingualNeural',
      'en',
      'm',
      'us',
    ),
    edge(
      'edge-christopher',
      'Christopher — Edge · en-US-ChristopherNeural',
      'en-US-ChristopherNeural',
      'en',
      'm',
      'us',
    ),
    edge(
      'edge-emma-multi',
      'Emma — Edge · en-US-EmmaMultilingualNeural',
      'en-US-EmmaMultilingualNeural',
      'en',
      'f',
      'us',
    ),
    edge('edge-eric', 'Eric — Edge · en-US-EricNeural', 'en-US-EricNeural', 'en', 'm', 'us'),
    edge('edge-guy', 'Guy — Edge · en-US-GuyNeural', 'en-US-GuyNeural', 'en', 'm', 'us'),
    edge('edge-jenny', 'Jenny — Edge · en-US-JennyNeural', 'en-US-JennyNeural', 'en', 'f', 'us'),
    edge(
      'edge-michelle',
      'Michelle — Edge · en-US-MichelleNeural',
      'en-US-MichelleNeural',
      'en',
      'f',
      'us',
    ),
    edge('edge-roger', 'Roger — Edge · en-US-RogerNeural', 'en-US-RogerNeural', 'en', 'm', 'us'),
    edge(
      'edge-steffan',
      'Steffan — Edge · en-US-SteffanNeural',
      'en-US-SteffanNeural',
      'en',
      'm',
      'us',
    ),
    edge('edge-libby', 'Libby — Edge · en-GB-LibbyNeural', 'en-GB-LibbyNeural', 'en', 'f', 'gb'),
    edge('edge-maisie', 'Maisie — Edge · en-GB-MaisieNeural', 'en-GB-MaisieNeural', 'en', 'f', 'gb'),
    edge('edge-ryan', 'Ryan — Edge · en-GB-RyanNeural', 'en-GB-RyanNeural', 'en', 'm', 'gb'),
    edge('edge-sonia', 'Sonia — Edge · en-GB-SoniaNeural', 'en-GB-SoniaNeural', 'en', 'f', 'gb'),
    edge('edge-thomas', 'Thomas — Edge · en-GB-ThomasNeural', 'en-GB-ThomasNeural', 'en', 'm', 'gb'),
    edge(
      'edge-natasha',
      'Natasha — Edge · en-AU-NatashaNeural',
      'en-AU-NatashaNeural',
      'en',
      'f',
      'au',
    ),
    edge('edge-clara', 'Clara — Edge · en-CA-ClaraNeural', 'en-CA-ClaraNeural', 'en', 'f', 'ca'),
    edge('edge-liam', 'Liam — Edge · en-CA-LiamNeural', 'en-CA-LiamNeural', 'en', 'm', 'ca'),
    edge('edge-connor', 'Connor — Edge · en-IE-ConnorNeural', 'en-IE-ConnorNeural', 'en', 'm', 'ie'),
    edge('edge-emily', 'Emily — Edge · en-IE-EmilyNeural', 'en-IE-EmilyNeural', 'en', 'f', 'ie'),
    edge(
      'edge-neerja',
      'Neerja — Edge · en-IN-NeerjaNeural',
      'en-IN-NeerjaNeural',
      'en',
      'f',
      'in',
    ),
    edge(
      'edge-neerja-expressive',
      'Neerja — Edge · en-IN-NeerjaExpressiveNeural',
      'en-IN-NeerjaExpressiveNeural',
      'en',
      'f',
      'in',
    ),
    edge('edge-prabhat', 'Prabhat — Edge · en-IN-PrabhatNeural', 'en-IN-PrabhatNeural', 'en', 'm', 'in'),
  ],
  it: [
    kokoro(
      'kokoro-it-sara',
      'Sara — Kokoro · italien naturel',
      'kokoro-it-sara',
      'it',
      'f',
      'it',
      'kokoro-it-space',
    ),
    kokoro(
      'kokoro-it-nicola',
      'Nicola — Kokoro · italien naturel',
      'kokoro-it-nicola',
      'it',
      'm',
      'it',
      'kokoro-it-space',
    ),
    edge('edge-elsa', 'Elsa — Edge · it-IT-ElsaNeural', 'it-IT-ElsaNeural', 'it', 'f', 'it', true),
    edge('edge-diego', 'Diego — Edge · it-IT-DiegoNeural', 'it-IT-DiegoNeural', 'it', 'm', 'it'),
    edge(
      'edge-isabella-it',
      'Isabella — Edge · it-IT-IsabellaNeural',
      'it-IT-IsabellaNeural',
      'it',
      'f',
      'it',
    ),
  ],
  de: [
    kokoro(
      'kokoro-de-heart',
      'Ava — Kokoro · allemand, accent US',
      'kokoro-de-heart',
      'de',
      'f',
      'us',
      'kokoro-multi-space',
      false,
      true,
    ),
    kokoro(
      'kokoro-de-michael',
      'Michael — Kokoro · allemand, accent US',
      'kokoro-de-michael',
      'de',
      'm',
      'us',
      'kokoro-multi-space',
      false,
      true,
    ),
    edge('edge-katja', 'Katja — Edge · de-DE-KatjaNeural', 'de-DE-KatjaNeural', 'de', 'f', 'de', true),
    edge('edge-conrad', 'Conrad — Edge · de-DE-ConradNeural', 'de-DE-ConradNeural', 'de', 'm', 'de'),
    edge('edge-tanja', 'Tanja — Edge · de-DE-TanjaNeural', 'de-DE-TanjaNeural', 'de', 'f', 'de'),
    edge(
      'edge-christoph',
      'Christoph — Edge · de-DE-ChristophNeural',
      'de-DE-ChristophNeural',
      'de',
      'm',
      'de',
    ),
    edge('edge-ingrid', 'Ingrid — Edge · de-AT-IngridNeural', 'de-AT-IngridNeural', 'de', 'f', 'at'),
    edge('edge-jonas', 'Jonas — Edge · de-AT-JonasNeural', 'de-AT-JonasNeural', 'de', 'm', 'at'),
    edge('edge-jan', 'Jan — Edge · de-CH-JanNeural', 'de-CH-JanNeural', 'de', 'm', 'ch'),
    edge('edge-leni', 'Leni — Edge · de-CH-LeniNeural', 'de-CH-LeniNeural', 'de', 'f', 'ch'),
  ],
  es: [
    kokoro(
      'kokoro-es-dora',
      'Dora — Kokoro · espagnol naturel',
      'kokoro-es-dora',
      'es',
      'f',
      'es',
      'kokoro-es-space',
    ),
    kokoro(
      'kokoro-es-alex',
      'Alex — Kokoro · espagnol naturel',
      'kokoro-es-alex',
      'es',
      'm',
      'es',
      'kokoro-es-space',
    ),
    kokoro(
      'kokoro-es-santa',
      'Santa — Kokoro · espagnol naturel',
      'kokoro-es-santa',
      'es',
      'm',
      'es',
      'kokoro-es-space',
    ),
    edge('edge-elvira', 'Elvira — Edge · es-ES-ElviraNeural', 'es-ES-ElviraNeural', 'es', 'f', 'es', true),
    edge('edge-alvaro', 'Álvaro — Edge · es-ES-AlvaroNeural', 'es-ES-AlvaroNeural', 'es', 'm', 'es'),
    edge('edge-ximena', 'Ximena — Edge · es-ES-XimenaNeural', 'es-ES-XimenaNeural', 'es', 'f', 'es'),
    edge('edge-dalia', 'Dalia — Edge · es-MX-DaliaNeural', 'es-MX-DaliaNeural', 'es', 'f', 'mx'),
    edge('edge-jorge', 'Jorge — Edge · es-MX-JorgeNeural', 'es-MX-JorgeNeural', 'es', 'm', 'mx'),
    edge('edge-elena', 'Elena — Edge · es-AR-ElenaNeural', 'es-AR-ElenaNeural', 'es', 'f', 'ar'),
    edge('edge-tomas', 'Tomás — Edge · es-AR-TomasNeural', 'es-AR-TomasNeural', 'es', 'm', 'ar'),
    edge(
      'edge-gonzalo',
      'Gonzalo — Edge · es-CO-GonzaloNeural',
      'es-CO-GonzaloNeural',
      'es',
      'm',
      'co',
    ),
    edge('edge-salome', 'Salomé — Edge · es-CO-SalomeNeural', 'es-CO-SalomeNeural', 'es', 'f', 'co'),
    edge(
      'edge-catalina',
      'Catalina — Edge · es-CL-CatalinaNeural',
      'es-CL-CatalinaNeural',
      'es',
      'f',
      'cl',
    ),
    edge(
      'edge-lorenzo',
      'Lorenzo — Edge · es-CL-LorenzoNeural',
      'es-CL-LorenzoNeural',
      'es',
      'm',
      'cl',
    ),
    edge('edge-alex-pe', 'Álex — Edge · es-PE-AlexNeural', 'es-PE-AlexNeural', 'es', 'm', 'pe'),
    edge('edge-camila', 'Camila — Edge · es-PE-CamilaNeural', 'es-PE-CamilaNeural', 'es', 'f', 'pe'),
  ],
};

export const DEFAULT_VOICE_BY_LANG: Record<Lang, string> = {
  // Kokoro's French Space is pleasant but runs on a CPU Space at ~1x real
  // time, so a long line took ~15 s to start. Edge's neural French voice is
  // free and keyless too, and answers in ~1-2 s; it is the default so ARIA
  // speaks immediately. Élodie (Kokoro) remains one choice away in the picker.
  fr: 'edge-denise',
  en: 'edge-ava',
  it: 'edge-elsa',
  de: 'edge-katja',
  es: 'edge-elvira',
};

export const DEFAULT_VOICE_ID = DEFAULT_VOICE_BY_LANG.fr;

const STORAGE_KEY = 'aetherfall.aria.voice.settings';

// The previous build used TTS.ai/Kokoro, including four fake pitch-shifted
// copies of ff_siwis, then the experimental Qwen3 Space. Those preferences now
// resolve to the current French default instead of a provider no longer used.
const LEGACY_VOICE_IDS: Record<string, string> = {
  'qwen-vivian': 'edge-denise',
  'kokoro-siwis': 'edge-denise',
  'kokoro-siwis-douce': 'edge-denise',
  'kokoro-siwis-grave': 'edge-denise',
  'kokoro-siwis-claire': 'edge-denise',
};

export function clampSpeed(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(1.2, Math.max(0.8, Math.round(value * 100) / 100));
}

export function voiceOptions(lang: Lang): VoiceOption[] {
  return VOICE_GROUPS[lang] ?? VOICE_GROUPS.fr;
}

export function defaultVoiceId(lang: Lang): string {
  return DEFAULT_VOICE_BY_LANG[lang] ?? DEFAULT_VOICE_ID;
}

export function voiceOption(id: string): VoiceOption {
  const normalized = LEGACY_VOICE_IDS[id] ?? id;
  for (const group of Object.values(VOICE_GROUPS)) {
    const found = group.find((option) => option.id === normalized);
    if (found) return found;
  }
  return VOICE_GROUPS.fr.find((option) => option.id === defaultVoiceId('fr')) ?? VOICE_GROUPS.fr[0];
}

export function voiceLang(id: string): Lang {
  return voiceOption(id).lang;
}

export function loadVoiceSettings(lang: Lang = 'fr'): VoiceSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { voiceId: defaultVoiceId(lang), speed: 1 };
    const parsed = JSON.parse(raw) as Partial<VoiceSettings>;
    const option = voiceOption(String(parsed.voiceId ?? ''));
    const voiceId = option.lang === lang ? option.id : defaultVoiceId(lang);
    return {
      voiceId,
      speed: clampSpeed(Number(parsed.speed ?? 1)),
    };
  } catch {
    return { voiceId: defaultVoiceId(lang), speed: 1 };
  }
}

export function saveVoiceSettings(settings: VoiceSettings): void {
  try {
    const next: VoiceSettings = {
      voiceId: voiceOption(settings.voiceId).id,
      speed: clampSpeed(settings.speed),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* preference only — the voice keeps working without storage */
  }
}
