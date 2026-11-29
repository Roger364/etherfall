import { useState } from 'react';
import { useGame } from '../game/store';
import { useI18n } from '../game/i18nProvider';
import { dailyKey, dailySeed, readDailyRecord } from '../game/contracts';
import { DIFFICULTY_ORDER, readDifficulty, writeDifficulty } from '../game/difficulty';
import { LangSwitch } from './LangSwitch';
import { Archive } from './Archive';

export function Intro({ onHelp, onMission }: { onHelp: () => void; onMission: () => void }) {
  const { dispatch } = useGame();
  const { t } = useI18n();
  const [difficulty, setDifficulty] = useState(() => readDifficulty());
  const [archiveOpen, setArchiveOpen] = useState(false);
  const today = dailyKey();
  const dailyDone = readDailyRecord()?.date === today;

  const chooseDifficulty = (value: (typeof DIFFICULTY_ORDER)[number]) => {
    setDifficulty(value);
    writeDifficulty(value);
  };

  return (
    <main className="intro">
      <div className="intro-lang">
        <LangSwitch />
      </div>
      <div className="intro-grid">
        <div className="intro-left">
          <div className="intro-eyebrow">
            <span className="dot-live" /> {t('intro.eyebrow')}
          </div>
          <h1 className="intro-title">
            Æther<em>fall</em>
          </h1>
          <p className="intro-tag">{t('intro.tag')}</p>
          <p className="intro-p">{t('intro.p')}</p>
          <div className="intro-difficulty">
            <span className="eyebrow">{t('difficulty.title')}</span>
            <div className="difficulty-options" role="group" aria-label={t('difficulty.title')}>
              {DIFFICULTY_ORDER.map((id) => (
                <button
                  key={id}
                  type="button"
                  className={`difficulty-option ${difficulty === id ? 'active' : ''}`}
                  aria-pressed={difficulty === id}
                  onClick={() => chooseDifficulty(id)}
                >
                  {t(`difficulty.${id}`)}
                </button>
              ))}
            </div>
            <p className="difficulty-description">{t(`difficulty.${difficulty}.desc`)}</p>
          </div>
          <button type="button" className="mission-teaser" onClick={onMission}>
            <span className="mt-top">
              <span className="eyebrow">{t('mission.eyebrow')}</span>
              <span className="mt-main">{t('mission.title')}</span>
              <span className="mt-cta">{t('mission.introCta')} →</span>
            </span>
            <span className="mt-sub">{t('mission.teaser')}</span>
          </button>
          <div className="intro-actions">
            <button
              type="button"
              className="btn primary big"
              onClick={() =>
                dispatch({
                  type: 'start',
                  seed: Math.floor(Math.random() * 1_000_000),
                  difficulty,
                })
              }
            >
              {t('intro.start')} <span className="arr">→</span>
            </button>
            <button type="button" className="btn ghost big" onClick={onHelp}>
              {t('intro.briefing')}
            </button>
            <button type="button" className="btn ghost big" onClick={() => setArchiveOpen(true)}>
              {t('intro.archive')}
            </button>
            <button
              type="button"
              className="btn ghost big"
              disabled={dailyDone}
              onClick={() =>
                dispatch({ type: 'start', seed: dailySeed(), daily: today, difficulty })
              }
            >
              {dailyDone ? t('intro.dailyDone') : t('intro.daily')}
            </button>
          </div>
          <div className="intro-meta">
            <span>
              <i /> {t('intro.meta1')}
            </span>
            <span>
              <i /> {t('intro.meta2')}
            </span>
            <span>
              <i /> {t('intro.meta3')}
            </span>
            <span>
              <i /> {t('intro.meta4')}
            </span>
          </div>
        </div>

        <div className="intro-art" aria-hidden="true">
          <div className="planet-art">
            <div className="pa-orbit o1" />
            <div className="pa-orbit o2" />
            <div className="pa-orbit o3" />
            <div className="pa-body">
              <div className="pa-grid" />
            </div>
            <div className="pa-rim" />
            <div className="pa-moon" />
            <div className="pa-coords mono">
              <span>14h 22m 09s</span>
              <span>−62° 41′ 18″</span>
            </div>
            <span className="pa-label">
              XYLOS-9
              <i>{t('intro.class')}</i>
            </span>
          </div>
        </div>
      </div>

      <footer className="intro-foot">
        <span>{t('intro.foot')}</span>
        <span className="mono">{t('intro.sector')}</span>
      </footer>
      {archiveOpen && <Archive onClose={() => setArchiveOpen(false)} />}
    </main>
  );
}
