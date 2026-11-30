import { useCallback, useEffect, useRef, useState } from 'react';
import { useGame } from '../game/store';
import { askAria, greet, localAnswer, suggestions, type ChatMsg } from '../game/assistant';
import {
  applyProfile,
  effectiveTextSettings,
  loadTextSettings,
  normalizeTextSettings,
  saveTextSettings,
  type AriaDetail,
  type AriaProfile,
  type AriaStyle,
  type AriaTextSettings,
  type AriaTone,
} from '../game/assistantConfig';
import { AriaFace, detectEmotion, type AriaEmotion, type AriaFaceState } from './AriaFace';
import { AriaVoice, isAutoplayBlocked, speechText } from '../game/voice';
import {
  clampSpeed,
  defaultVoiceId,
  loadVoiceSettings,
  saveVoiceSettings,
  voiceLang,
  voiceOption,
  voiceOptions,
  type VoiceSettings,
} from '../game/voiceConfig';
import { LANGS, langMeta, type Lang } from '../game/i18n';
import { useI18n } from '../game/i18nProvider';
import { Icon } from './Icon';

const VOICE_KEY = 'aetherfall.aria.voice';
const speechReady =
  typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

/** Sentence-sized captions: readable on their own, but short enough to follow the voice. */
function captionChunks(text: string): string[] {
  const sentences = text.split(/(?<=[.!?…])\s+/);
  const chunks: string[] = [];
  for (const sentence of sentences) {
    const clean = sentence.trim();
    if (!clean) continue;
    if (clean.length <= 150) {
      chunks.push(clean);
      continue;
    }
    let current = '';
    for (const word of clean.split(/\s+/)) {
      if (current && current.length + word.length + 1 > 120) {
        chunks.push(current);
        current = word;
      } else {
        current = current ? `${current} ${word}` : word;
      }
    }
    if (current) chunks.push(current);
  }
  return chunks.length ? chunks : [text];
}

function captionAt(chunks: string[], currentTime: number, duration: number): number {
  if (chunks.length < 2 || !Number.isFinite(duration) || duration <= 0) return 0;
  const weights = chunks.map((chunk) => chunk.length + (/[.!?…]$/.test(chunk) ? 12 : 0));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const target = Math.min(0.999, Math.max(0, currentTime / duration)) * total;
  let elapsed = 0;
  for (let i = 0; i < chunks.length; i += 1) {
    elapsed += weights[i] ?? 0;
    if (target < elapsed) return i;
  }
  return chunks.length - 1;
}

function readVoicePref(): boolean {
  try {
    const value = localStorage.getItem(VOICE_KEY);
    return value === null ? true : value === '1';
  } catch {
    return true;
  }
}

function pickVoice(locale: string): SpeechSynthesisVoice | undefined {
  if (!speechReady) return undefined;
  const voices = window.speechSynthesis.getVoices();
  const short = locale.slice(0, 2).toLowerCase();
  const matching = voices.filter((voice) => voice.lang.toLowerCase().startsWith(short));
  const preferred = matching.find((voice) =>
    /amelie|amélie|audrey|aurore|denise|elodie|hortense|julie|marie|virginie|ava|katja|elsa|elvira|female|femme/i.test(
      voice.name,
    ),
  );
  return preferred ?? matching[0];
}

const cloudReady = typeof window !== 'undefined' && typeof Audio !== 'undefined';

export function Assistant({
  open,
  onOpen,
  onClose,
}: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const { state: s } = useGame();
  const { t, lang } = useI18n();
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [voiceOn, setVoiceOn] = useState(() => (cloudReady || speechReady) && readVoicePref());
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(() => loadVoiceSettings(lang));
  const [voicePanel, setVoicePanel] = useState(false);
  const [textSettings, setTextSettings] = useState<AriaTextSettings>(() => loadTextSettings());
  const [textPanel, setTextPanel] = useState(false);
  const [textNote, setTextNote] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);
  const [voiceBlocked, setVoiceBlocked] = useState(false);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceFallback, setVoiceFallback] = useState(false);
  const [voiceUnavailable, setVoiceUnavailable] = useState(false);
  const [portraitLarge, setPortraitLarge] = useState(false);
  const [emotion, setEmotion] = useState<AriaEmotion>('neutral');
  const [bark, setBark] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const seedRef = useRef(s.seed);
  const spokenRef = useRef(0);
  const spokenTextRef = useRef('');
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const voiceRef = useRef<AriaVoice | null>(null);
  if (!voiceRef.current) voiceRef.current = new AriaVoice();
  const audioRef = useRef<HTMLAudioElement>(null);
  const seqRef = useRef(0);
  const settingsRef = useRef<VoiceSettings>(voiceSettings);
  const barkTimer = useRef<number | undefined>(undefined);
  const captionPartsRef = useRef<string[]>([]);
  const captionIndexRef = useRef(0);
  const msgsRef = useRef(msgs);
  useEffect(() => {
    msgsRef.current = msgs;
  }, [msgs]);

  const cancelSpeech = useCallback(() => {
    seqRef.current += 1;
    voiceRef.current?.stop();
    if (speechReady) window.speechSynthesis.cancel();
    utteranceRef.current = null;
    setSpeaking(false);
    setVoiceNote(null);
    setFallbackNote(null);
    setVoiceBlocked(false);
    setVoiceLoading(false);
    setVoiceFallback(false);
    setVoiceUnavailable(false);
    setCaption('');
    captionPartsRef.current = [];
    captionIndexRef.current = 0;
  }, []);

  const speakSystem = useCallback(
    (text: string, token: number, speed: number, locale: string) => {
      if (!speechReady || token !== seqRef.current) {
        setSpeaking(false);
        setVoiceLoading(false);
        return;
      }
      const voice = pickVoice(locale);
      // Without a voice for this language, stay silent rather than reading with a foreign accent.
      if (!voice) {
        setVoiceNote(t('aria.noteNoVoice'));
        setSpeaking(false);
        setVoiceLoading(false);
        setVoiceFallback(false);
        setVoiceUnavailable(true);
        return;
      }
      const synth = window.speechSynthesis;
      // cancelSpeech already cancelled the previous line before this fallback
      // was requested. Calling cancel() again here made Chromium drop the new
      // utterance when the network failed almost immediately.
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = locale;
      utterance.rate = clampSpeed(speed);
      utterance.pitch = 1;
      utterance.volume = 0.95;
      utterance.onstart = () => {
        if (token !== seqRef.current) return;
        setSpeaking(true);
        setVoiceLoading(false);
        setVoiceFallback(true);
        setVoiceUnavailable(false);
        setCaption(text);
      };
      utterance.onend = () => {
        if (utteranceRef.current !== utterance) return;
        utteranceRef.current = null;
        setSpeaking(false);
        setVoiceLoading(false);
        setCaption('');
      };
      utterance.onerror = () => {
        if (utteranceRef.current !== utterance) return;
        utteranceRef.current = null;
        setSpeaking(false);
        setVoiceLoading(false);
        setVoiceFallback(false);
        setVoiceUnavailable(true);
      };
      utteranceRef.current = utterance;
      synth.speak(utterance);
    },
    [t],
  );

  const speakWith = useCallback(
    (text: string, settings: VoiceSettings) => {
      if (!(cloudReady || speechReady) || !text.trim()) return;
      const spoken = speechText(text);
      if (!spoken) return;
      spokenTextRef.current = spoken;
      const captionParts = captionChunks(spoken);
      captionPartsRef.current = captionParts;
      captionIndexRef.current = 0;
      setCaption(captionParts[0] ?? '');
      const speed = clampSpeed(settings.speed);
      const locale = langMeta(voiceLang(settings.voiceId)).locale;
      cancelSpeech();
      const token = seqRef.current;
      setVoiceLoading(true);
      setVoiceFallback(false);
      setVoiceUnavailable(false);
      const engine = voiceRef.current;
      if (!engine) {
        speakSystem(spoken, token, speed, locale);
        return;
      }
      engine.play(
        spoken,
        {
          onStart: () => {
            if (token !== seqRef.current) return;
            setSpeaking(true);
            setVoiceBlocked(false);
            setVoiceLoading(false);
            setVoiceNote(null);
            setCaption(captionParts[0] ?? '');
          },
          onTime: (currentTime, duration) => {
            if (token !== seqRef.current) return;
            const index = captionAt(captionParts, currentTime, duration);
            if (index === captionIndexRef.current) return;
            captionIndexRef.current = index;
            setCaption(captionParts[index] ?? '');
          },
          onEnd: () => {
            if (token !== seqRef.current) return;
            setSpeaking(false);
            setVoiceLoading(false);
            setCaption('');
          },
          onFail: (error) => {
            if (token !== seqRef.current) return;
            setVoiceLoading(false);
            setFallbackNote(null);
            if (isAutoplayBlocked(error)) {
              setSpeaking(false);
              setVoiceBlocked(true);
              setVoiceNote(t('aria.noteBlocked'));
              return;
            }
            setVoiceUnavailable(!speechReady);
            setVoiceFallback(speechReady);
            setVoiceNote(speechReady ? t('aria.noteThird') : t('aria.noteThirdNo'));
            speakSystem(spoken, token, speed, locale);
          },
          onFallback: (message) => {
            if (token !== seqRef.current) return;
            // A provider outage must be visible: a player who hears a different
            // voice needs to know the game switched rather than broke.
            setFallbackNote(message);
            setVoiceFallback(true);
            setVoiceNote(null);
          },
        },
        { voiceId: settings.voiceId, speed },
      );
    },
    [cancelSpeech, speakSystem, t],
  );

  const speak = useCallback((text: string) => speakWith(text, settingsRef.current), [speakWith]);

  // Scripted reactions arrive from the game loop. They join the conversation,
  // and when the panel is closed they surface as a short ARIA bubble.
  useEffect(() => {
    const onBark = (event: Event) => {
      const text = (event as CustomEvent<string>).detail?.trim();
      if (!text) return;
      const nextLength = msgsRef.current.length + 1;
      const message: ChatMsg = { role: 'assistant', content: text };
      setMsgs((prev) => [...prev, message]);
      setEmotion(detectEmotion(text));

      if (!open) {
        spokenRef.current = Math.max(spokenRef.current, nextLength);
        setBark(text);
        window.clearTimeout(barkTimer.current);
        barkTimer.current = window.setTimeout(() => setBark(null), 8000);
        if (voiceOn && !speaking) speak(text);
      }
    };

    window.addEventListener('aetherfall:aria-bark', onBark);
    return () => window.removeEventListener('aetherfall:aria-bark', onBark);
  }, [open, voiceOn, speaking, speak]);

  useEffect(() => {
    if (!open) return;
    setBark(null);
    window.clearTimeout(barkTimer.current);
  }, [open]);

  useEffect(() => () => window.clearTimeout(barkTimer.current), []);

  useEffect(() => {
    if (!speechReady) return;
    const warm = () => window.speechSynthesis.getVoices();
    warm();
    window.speechSynthesis.addEventListener('voiceschanged', warm);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', warm);
  }, []);

  useEffect(() => {
    if (audioRef.current) voiceRef.current?.bind(audioRef.current);
  }, []);

  // The HUD's sound switch controls the ambience, but a player who mutes the
  // game expects ARIA to stop too. The dedicated voice switch still owns the
  // preference; this only cuts the line that is currently playing.
  useEffect(() => {
    const stopForMute = () => cancelSpeech();
    window.addEventListener('aetherfall:sound-mute', stopForMute);
    return () => window.removeEventListener('aetherfall:sound-mute', stopForMute);
  }, [cancelSpeech]);

  // A new expedition — or a new site language — starts a fresh conversation in
  // that language, so ARIA never keeps speaking the previous one.
  useEffect(() => {
    seedRef.current = s.seed;
    const opening = greet(s);
    setMsgs([{ role: 'assistant', content: opening }]);
    setEmotion(detectEmotion(opening));
    setBusy(false);
    spokenRef.current = 0;
    spokenTextRef.current = '';
    cancelSpeech();
  }, [s.seed, lang, cancelSpeech]);

  useEffect(() => {
    if (!open) return;
    if (!msgs.length) setEmotion(detectEmotion(greet(s)));
    setMsgs((prev) => (prev.length ? prev : [{ role: 'assistant', content: greet(s) }]));
    const timer = window.setTimeout(() => inputRef.current?.focus(), 140);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open || !voiceOn) return;
    const last = msgs[msgs.length - 1];
    if (!last || last.role !== 'assistant') return;
    if (msgs.length <= spokenRef.current) return;
    spokenRef.current = msgs.length;
    speak(last.content);
  }, [msgs, open, voiceOn, speak]);

  useEffect(() => {
    if (!open) cancelSpeech();
    return () => cancelSpeech();
  }, [open, cancelSpeech]);

  useEffect(() => {
    if (!open) return;
    const body = bodyRef.current;
    if (!body) return;
    body.scrollTo({ top: body.scrollHeight, behavior: 'smooth' });
  }, [msgs, busy, open]);

  // Follow the language: a speaker from another language would read the new
  // copy with the wrong accent, so move to that language's default voice.
  useEffect(() => {
    if (voiceLang(settingsRef.current.voiceId) === lang) return;
    const next: VoiceSettings = {
      voiceId: defaultVoiceId(lang),
      speed: settingsRef.current.speed,
    };
    settingsRef.current = next;
    setVoiceSettings(next);
    saveVoiceSettings(next);
    cancelSpeech();
  }, [lang, cancelSpeech]);

  const send = async (raw: string) => {
    const text = raw.trim().slice(0, 400);
    if (!text || busy) return;
    cancelSpeech();
    const ariaSettings = effectiveTextSettings(s, textSettings);
    const seed = s.seed;
    const user: ChatMsg = { role: 'user', content: text };
    const history = [...msgs, user];

    setMsgs(history);
    setInput('');
    setBusy(true);
    setEmotion('focused');

    try {
      const reply = await askAria(history, s, lang, ariaSettings);
      if (seedRef.current === seed) {
        setMsgs((prev) => [...prev, { role: 'assistant', content: reply }]);
        setEmotion(detectEmotion(reply));
      }
    } catch {
      if (seedRef.current === seed) {
        const dailyReason = Boolean(s.daily);
        setMsgs((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: localAnswer(text, s, ariaSettings),
            local: true,
            localReason: dailyReason ? 'daily' : 'fallback',
          },
        ]);
        setEmotion('concerned');
      }
    } finally {
      if (seedRef.current === seed) setBusy(false);
    }
  };

  const updateSettings = (patch: Partial<VoiceSettings>, preview: string | null) => {
    const next: VoiceSettings = {
      voiceId: patch.voiceId ?? settingsRef.current.voiceId,
      speed: clampSpeed(patch.speed ?? settingsRef.current.speed),
    };
    settingsRef.current = next;
    setVoiceSettings(next);
    saveVoiceSettings(next);
    cancelSpeech();
    setVoiceNote(null);
    setVoiceBlocked(false);
    spokenRef.current = msgs.length;
    if (preview) speakWith(preview, next);
  };

  const commitTextSettings = (next: AriaTextSettings) => {
    const normalized = normalizeTextSettings(next);
    setTextSettings(normalized);
    saveTextSettings(normalized);
    setTextNote(t('aria.textSaved'));
  };

  const chooseProfile = (profile: AriaProfile) => commitTextSettings(applyProfile(profile));

  const updateText = (patch: Partial<AriaTextSettings>) =>
    commitTextSettings({ ...textSettings, ...patch });

  const resetText = () => commitTextSettings(normalizeTextSettings(null));

  const testText = () => {
    const reply = localAnswer(t('aria.suggest1'), s, textSettings);
    setMsgs((prev) => [...prev, { role: 'assistant', content: reply, local: true }]);
    setEmotion(detectEmotion(reply));
  };

  const changeVoice = (id: string) => {
    const option = voiceOption(id);
    // A single preview phrase keeps repeated auditions consistent and makes
    // the Edge-to-Google fallback easy to observe in the panel.
    updateSettings({ voiceId: option.id }, t('aria.preview'));
  };

  const testVoice = () => {
    speakWith(t('aria.preview'), settingsRef.current);
  };

  const toggleVoice = () => {
    const next = !voiceOn;
    setVoiceOn(next);
    try {
      localStorage.setItem(VOICE_KEY, next ? '1' : '0');
    } catch {
      /* local preference only */
    }
    if (!next) {
      cancelSpeech();
    } else {
      setVoiceNote(null);
      setVoiceBlocked(false);
      spokenRef.current = msgs.length;
      setEmotion('warm');
      speak(t('aria.enabled'));
    }
  };

  const retrySpeech = () => {
    const last = [...msgs].reverse().find((m) => m.role === 'assistant');
    const text = spokenTextRef.current || last?.content;
    if (text) {
      setVoiceNote(null);
      setFallbackNote(null);
      setVoiceBlocked(false);
      speak(text);
    }
  };

  const canVoice = cloudReady || speechReady;
  const currentVoice = voiceOption(voiceSettings.voiceId);
  const voiceState = voiceLoading
    ? 'loading'
    : speaking
      ? 'speaking'
      : voiceUnavailable
        ? 'unavailable'
        : voiceFallback
          ? 'fallback'
          : 'idle';
  const voiceStateKey =
    voiceState === 'loading'
      ? 'aria.statusLoading'
      : voiceState === 'speaking'
        ? 'aria.statusSpeak'
        : voiceState === 'unavailable'
          ? 'aria.statusUnavailable'
          : voiceState === 'fallback'
            ? 'aria.statusFallback'
            : 'aria.statusIdle';
  const faceState: AriaFaceState =
    busy || voiceLoading ? 'thinking' : speaking ? 'speaking' : 'listening';
  const voiceTitle = !canVoice
    ? t('aria.noVoice')
    : voiceOn
      ? t('aria.voiceOn')
      : t('aria.voiceOff');
  const voiceHint = [
    t(currentVoice.gender === 'f' ? 'voice.female' : 'voice.male'),
    t(`voice.region.${currentVoice.region}`),
    currentVoice.isDefault ? t('voice.default') : null,
    t(currentVoice.voice.startsWith('kokoro-') ? 'voice.kokoroFree' : 'voice.edgeFree'),
  ]
    .filter(Boolean)
    .join(' · ');
  const canRetry =
    voiceBlocked || Boolean(fallbackNote) || Boolean(voiceNote && !voiceUnavailable);

  const textProfiles: Array<{ value: AriaProfile; label: string }> = [
    { value: 'conseiller', label: t('aria.profile.conseiller') },
    { value: 'narrateur', label: t('aria.profile.narrateur') },
    { value: 'technicien', label: t('aria.profile.technicien') },
    { value: 'personnalise', label: t('aria.profile.personnalise') },
  ];
  const textTones: Array<{ value: AriaTone; label: string }> = [
    { value: 'calme', label: t('aria.tone.calme') },
    { value: 'chaleureux', label: t('aria.tone.chaleureux') },
    { value: 'strict', label: t('aria.tone.strict') },
    { value: 'joueur', label: t('aria.tone.joueur') },
  ];
  const textStyles: Array<{ value: AriaStyle; label: string }> = [
    { value: 'tactique', label: t('aria.style.tactique') },
    { value: 'narratif', label: t('aria.style.narratif') },
    { value: 'technique', label: t('aria.style.technique') },
  ];
  const textDetails: Array<{ value: AriaDetail; label: string }> = [
    { value: 'bref', label: t('aria.detail.bref') },
    { value: 'standard', label: t('aria.detail.standard') },
    { value: 'detailler', label: t('aria.detail.detailler') },
  ];

  return (
    <>
      {!open && bark && (
        <div className="aria-bark" role="status" aria-live="polite">
          <b>ARIA</b>
          <span>{bark}</span>
        </div>
      )}

      {!open && (
        <button
          type="button"
          className="aria-orb"
          onClick={() => {
            setBark(null);
            onOpen();
          }}
          aria-label={t('hud.ariaOpen')}
          title={t('hud.ariaTitle')}
        >
          <AriaFace size={52} state="listening" emotion={emotion} />
          <span className="aria-orb-tag" aria-hidden="true">
            ARIA
          </span>
        </button>
      )}

      {open && (
        <div className="aria-layer">
          <button
            type="button"
            className="aria-backdrop"
            tabIndex={-1}
            onClick={onClose}
            aria-label={t('aria.close')}
          />
          <section className="aria" role="dialog" aria-label={t('hud.ariaTitle')}>
            <header className="aria-head">
              <span
                className={`aria-portrait ${portraitLarge ? 'large' : ''}`}
                style={{ width: portraitLarge ? 160 : 80, height: portraitLarge ? 160 : 80 }}
              >
                <AriaFace size={portraitLarge ? 160 : 80} state={faceState} emotion={emotion} />
                <button
                  type="button"
                  className="aria-portrait-toggle"
                  onClick={() => setPortraitLarge((large) => !large)}
                  aria-pressed={portraitLarge}
                  aria-label={portraitLarge ? t('aria.portraitShrink') : t('aria.portraitGrow')}
                  title={portraitLarge ? t('aria.portraitShrink') : t('aria.portraitGrow')}
                >
                  <Icon name={portraitLarge ? 'collapse' : 'expand'} size={12} />
                </button>
              </span>
              <span className="aria-id">
                <strong className="aria-name">ARIA</strong>
                <span
                  className={`aria-state ${busy ? 'busy' : ''} ${voiceState !== 'idle' ? voiceState : ''}`}
                >
                  {speaking ? (
                    <span className="aria-eq" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                  ) : (
                    <i className="aria-state-dot" aria-hidden="true" />
                  )}
                  {busy ? t('aria.statusBusy') : t(voiceStateKey)}
                </span>
              </span>
              <button
                type="button"
                className={`aria-voice ${voicePanel ? 'on' : ''}`}
                onClick={() => setVoicePanel((shown) => !shown)}
                aria-expanded={voicePanel}
                aria-controls="aria-voice-panel"
                aria-label={t('aria.configure')}
                title={t('aria.configure')}
                disabled={!canVoice}
              >
                <Icon name="sliders" size={14} />
              </button>
              <button
                type="button"
                className={`aria-voice ${textPanel ? 'on' : ''}`}
                onClick={() => setTextPanel((shown) => !shown)}
                aria-expanded={textPanel}
                aria-controls="aria-text-panel"
                aria-label={t('aria.textConfigure')}
                title={t('aria.textConfigure')}
              >
                <Icon name="menu" size={14} />
              </button>
              <button
                type="button"
                className={`aria-voice ${voiceOn ? 'on' : ''} ${speaking ? 'live' : ''}`}
                onClick={toggleVoice}
                aria-pressed={voiceOn}
                aria-label={voiceTitle}
                title={voiceTitle}
                disabled={!canVoice}
              >
                <Icon name={voiceOn ? 'sound' : 'mute'} size={14} />
              </button>
              <button type="button" className="aria-close" onClick={onClose} aria-label={t('aria.close')}>
                ×
              </button>
            </header>

            {speaking && caption && (
              <div className="aria-caption" role="status" aria-live="off">
                <span className="aria-caption-mark" aria-hidden="true">CC</span>
                <span>{caption}</span>
              </div>
            )}

            {voicePanel && canVoice && (
              <div className="aria-voice-panel" id="aria-voice-panel">
                <label className="aria-field">
                  <span className="aria-field-label">{t('aria.voiceLabel')}</span>
                  <select
                    className="aria-select"
                    value={voiceSettings.voiceId}
                    onChange={(e) => changeVoice(e.target.value)}
                  >
                    {voiceOptions(lang).some((option) => option.voice.startsWith('kokoro-')) && (
                      <optgroup label={t('aria.neuralGroup')}>
                        {voiceOptions(lang)
                          .filter((option) => option.voice.startsWith('kokoro-'))
                          .map((option) => (
                            <option key={option.id} value={option.id}>
                              {option.label}
                            </option>
                          ))}
                      </optgroup>
                    )}
                    <optgroup label={t('aria.edgeGroup')}>
                      {voiceOptions(lang)
                        .filter((option) => !option.voice.startsWith('kokoro-'))
                        .map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.label}
                          </option>
                        ))}
                    </optgroup>
                  </select>
                  {currentVoice.experimental && (
                    <span className="aria-voice-warning" role="note">
                      {t('voice.experimentalAccent')}
                    </span>
                  )}
                </label>
                <label className="aria-field">
                  <span className="aria-field-label">
                    {t('aria.rate')} <b className="mono">{voiceSettings.speed.toFixed(2)}×</b>
                  </span>
                  <input
                    className="aria-range"
                    type="range"
                    min={0.8}
                    max={1.2}
                    step={0.05}
                    value={voiceSettings.speed}
                    onChange={(e) => updateSettings({ speed: Number(e.target.value) }, null)}
                  />
                </label>
                <div className="aria-voice-actions">
                  {voiceLoading || speaking ? (
                    <button type="button" className="aria-voice-test" onClick={cancelSpeech}>
                      {t('aria.stop')}
                    </button>
                  ) : (
                    <button type="button" className="aria-voice-test" onClick={testVoice}>
                      {t('aria.test')}
                    </button>
                  )}
                  <span className="aria-voice-hint">{voiceHint}</span>
                </div>
              </div>
            )}

            {textPanel && (
              <div className="aria-voice-panel" id="aria-text-panel">
                <div className="aria-field-label">{t('aria.textTitle')}</div>
                <label className="aria-field">
                  <span className="aria-field-label">{t('aria.textProfile')}</span>
                  <select
                    className="aria-select"
                    value={textSettings.profile}
                    onChange={(e) => chooseProfile(e.target.value as AriaProfile)}
                  >
                    {textProfiles.map((profile) => (
                      <option key={profile.value} value={profile.value}>
                        {profile.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="aria-field">
                  <span className="aria-field-label">{t('aria.textTone')}</span>
                  <select
                    className="aria-select"
                    value={textSettings.tone}
                    onChange={(e) => {
                      updateText({ tone: e.target.value as AriaTone, profile: 'personnalise' });
                    }}
                  >
                    {textTones.map((tone) => (
                      <option key={tone.value} value={tone.value}>
                        {tone.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="aria-field">
                  <span className="aria-field-label">{t('aria.textStyle')}</span>
                  <select
                    className="aria-select"
                    value={textSettings.style}
                    onChange={(e) => {
                      updateText({ style: e.target.value as AriaStyle, profile: 'personnalise' });
                    }}
                  >
                    {textStyles.map((style) => (
                      <option key={style.value} value={style.value}>
                        {style.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="aria-field">
                  <span className="aria-field-label">{t('aria.textDetail')}</span>
                  <select
                    className="aria-select"
                    value={textSettings.detail}
                    onChange={(e) => {
                      updateText({ detail: e.target.value as AriaDetail, profile: 'personnalise' });
                    }}
                  >
                    {textDetails.map((detail) => (
                      <option key={detail.value} value={detail.value}>
                        {detail.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="aria-field">
                  <span className="aria-field-label">{t('aria.textLanguage')}</span>
                  <select
                    className="aria-select"
                    value={textSettings.language}
                    onChange={(e) => {
                      updateText({ language: e.target.value as 'auto' | Lang });
                    }}
                  >
                    <option value="auto">{t('aria.lang.auto')}</option>
                    {LANGS.map((language) => (
                      <option key={language.id} value={language.id}>
                        {language.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="aria-field">
                  <span className="aria-field-label">
                    {t('aria.textMaxWords')} <b className="mono">{textSettings.maxWords}</b>
                  </span>
                  <input
                    className="aria-range"
                    type="range"
                    min={20}
                    max={120}
                    step={10}
                    value={textSettings.maxWords}
                    onChange={(e) => {
                      updateText({ maxWords: Number(e.target.value), profile: 'personnalise' });
                    }}
                  />
                </label>
                <label className="aria-field">
                  <span className="aria-field-label">
                    {t('aria.textTemperature')} <b className="mono">{textSettings.temperature.toFixed(2)}</b>
                  </span>
                  <input
                    className="aria-range"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={textSettings.temperature}
                    onChange={(e) => {
                      updateText({ temperature: Number(e.target.value), profile: 'personnalise' });
                    }}
                  />
                </label>
                <label className="aria-field">
                  <span className="aria-field-label">{t('aria.textEnabled')}</span>
                  <input
                    type="checkbox"
                    checked={textSettings.enabled}
                    onChange={(e) => updateText({ enabled: e.target.checked })}
                  />
                </label>
                <label className="aria-field">
                  <span className="aria-field-label">{t('aria.textLore')}</span>
                  <input
                    type="checkbox"
                    checked={textSettings.loreStrict}
                    onChange={(e) => updateText({ loreStrict: e.target.checked })}
                  />
                </label>
                <div className="aria-voice-actions">
                  <button type="button" className="aria-voice-test" onClick={testText}>
                    {t('aria.textTest')}
                  </button>
                  <button type="button" className="aria-voice-test" onClick={resetText}>
                    {t('aria.textReset')}
                  </button>
                </div>
                {textNote && (
                  <div className="aria-voice-note" role="status">
                    <span>{textNote}</span>
                  </div>
                )}
              </div>
            )}

            {(voiceNote || fallbackNote) && (
              <div className="aria-voice-note" role="status">
                <span>{voiceNote ?? fallbackNote}</span>
                {canRetry && (
                  <button type="button" className="aria-voice-retry" onClick={retrySpeech}>
                    {t('aria.retry')}
                  </button>
                )}
              </div>
            )}

            <div className="aria-body" ref={bodyRef} role="log" aria-live="polite" aria-busy={busy}>
              {msgs.map((m, i) => (
                <div key={`${i}-${m.role}`} className={`aria-msg ${m.role}`}>
                  {m.role === 'assistant' && <span className="aria-who">ARIA</span>}
                  <p className="aria-text">{m.content}</p>
                  {m.local && (
                    <span className="aria-local">
                      {t(m.localReason === 'daily' ? 'aria.localDaily' : 'aria.local')}
                    </span>
                  )}
                </div>
              ))}
              {busy && (
                <div className="aria-msg assistant aria-wait">
                  <span className="aria-who">ARIA</span>
                  <span className="aria-typing" aria-label={t('aria.analyse')}>
                    <i />
                    <i />
                    <i />
                  </span>
                </div>
              )}
            </div>

            <div className="aria-chips">
              {suggestions().map((q) => (
                <button
                  key={q}
                  type="button"
                  className="aria-chip"
                  onClick={() => void send(q)}
                  disabled={busy}
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              className="aria-form"
              onSubmit={(e) => {
                e.preventDefault();
                void send(input);
              }}
            >
              <input
                ref={inputRef}
                className="aria-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t('aria.placeholder')}
                maxLength={400}
                aria-label={t('aria.inputLabel')}
              />
              <button
                type="submit"
                className="aria-send"
                disabled={busy || !input.trim()}
                aria-label={t('aria.send')}
              >
                →
              </button>
            </form>
            <div className="aria-foot">
              {t('aria.footer', {
                voice: currentVoice.label.split(' — ')[0].toUpperCase(),
              })}
            </div>
          </section>
        </div>
      )}
      <audio ref={audioRef} className="aria-audio" preload="auto" aria-hidden="true" />
    </>
  );
}
