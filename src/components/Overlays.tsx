import { useEffect, useState } from 'react';
import { EVENTS } from '../game/events';
import { OBJECTIVES } from '../game/data';
import { useGame } from '../game/store';
import { useI18n } from '../game/i18nProvider';
import { Icon } from './Icon';
import type { Toast } from '../game/types';
import { runRank, runScore } from '../game/score';
import { campaignComplete } from '../game/mission';
import { Archive } from './Archive';
import { useFocusTrap } from '../game/useFocusTrap';

export function Toasts() {
  const { state: s } = useGame();
  return (
    <div className="toasts">
      {s.toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  );
}

function ToastItem({ toast }: { toast: Toast }) {
  const { dispatch } = useGame();
  useEffect(() => {
    const id = window.setTimeout(() => dispatch({ type: 'dismiss-toast', id: toast.id }), 4200);
    return () => window.clearTimeout(id);
  }, [toast.id, dispatch]);
  return <div className={`toast ${toast.kind}`}>{toast.text}</div>;
}

export function EventModal() {
  const { state: s, dispatch } = useGame();
  const { t, tr } = useI18n();
  const ev = s.event ? EVENTS.find((e) => e.id === s.event?.id) : null;
  const containerRef = useFocusTrap(!!ev);
  if (!ev) return null;
  return (
    <div className="scrim">
      <div
        ref={containerRef as any}
        className="modal event-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-title"
        aria-describedby="event-text"
      >
        <div className="ev-glyph">
          <Icon name={ev.icon} size={30} />
        </div>
        <div className="eyebrow">
          {t('overlay.event', { sol: s.sol, cycle: s.cycle + 1 })}
          {ev.chain && (
            <span className="story-tag">
              {' '}
              · {t(`story.chain.${ev.chain.id}`)} · {t('story.stage', { n: ev.chain.stage })}
            </span>
          )}
        </div>
        <h2 className="ev-title" id="event-title">
          {tr(ev.title)}
        </h2>
        <p className="ev-text" id="event-text">
          {tr(ev.text)}
        </p>
        <div className="ev-choices">
          {ev.choices.map((c, i) => (
            <button
              key={i}
              type="button"
              className="choice"
              onClick={() => dispatch({ type: 'event-choice', index: i })}
            >
              <span className="choice-body">
                <span className="choice-label">{tr(c.label)}</span>
                <span className="choice-hint">{tr(c.hint)}</span>
              </span>
              <span className="choice-arrow">→</span>
            </button>
          ))}
        </div>
        <div className="ev-foot">{t('overlay.paused')}</div>
      </div>
    </div>
  );
}

export function Briefing({ onClose }: { onClose: () => void }) {
  const { state: s } = useGame();
  const { t, tr } = useI18n();
  const pending = OBJECTIVES.find((o) => !s.objectives.includes(o.id));
  const containerRef = useFocusTrap(true);

  return (
    <div className="scrim">
      <div ref={containerRef as any} className="modal briefing" role="dialog" aria-modal="true">
        <button type="button" className="tc-close" onClick={onClose} aria-label={t('tile.close')}>
          ×
        </button>
        <div className="eyebrow">{t('overlay.briefing')}</div>
        <h2 className="ev-title">{t('overlay.briefingTitle')}</h2>
        <p className="ev-text">{t('overlay.briefingP', { ship: 'Aurore' })}</p>

        <ol className="rules">
          <li>
            <b>{t('overlay.rule1Title')}</b> {t('overlay.rule1Body')}
          </li>
          <li>
            <b>{t('overlay.rule2Title')}</b> {t('overlay.rule2Body')}
          </li>
          <li>
            <b>{t('overlay.rule3Title')}</b> {t('overlay.rule3Body')}
          </li>
          <li>
            <b>{t('overlay.rule4Title')}</b> {t('overlay.rule4Body')}
          </li>
        </ol>

        <div className="keys">
          <span>
            <kbd>{t('overlay.click')}</kbd> {t('overlay.clickAct')}
          </span>
          <span>
            <kbd>{t('overlay.esc')}</kbd> {t('overlay.escAct')}
          </span>
          <span>
            <kbd>{t('overlay.space')}</kbd> {t('overlay.spaceAct')}
          </span>
          <span>
            <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> {t('overlay.numsAct')}
          </span>
        </div>

        {pending && (
          <div className="next-directive">
            <span className="eyebrow">{t('overlay.current')}</span>
            <strong>{tr(pending.title)}</strong>
            <span>{tr(pending.hint)}</span>
          </div>
        )}

        <button type="button" className="btn primary" onClick={onClose}>
          {s.status === 'intro' ? t('overlay.understood') : t('overlay.resume')}
        </button>
      </div>
    </div>
  );
}

export function FinaleModal() {
  const { state: s, dispatch } = useGame();
  const { t } = useI18n();
  if (s.finale !== 'choice') return null;
  const canStay = campaignComplete(s);

  return (
    <div className="scrim finale-scrim">
      <div className="modal finale-card" role="dialog" aria-modal="true" aria-labelledby="finale-title">
        <div className="end-glyph">
          <Icon name="beacon" size={38} />
        </div>
        <div className="eyebrow">{t('finale.eyebrow')}</div>
        <h2 className="ev-title" id="finale-title">
          {t('finale.title')}
        </h2>
        <p className="ev-text">{t('finale.lead')}</p>
        <div className="finale-choices">
          <button
            type="button"
            className="choice finale-choice escape"
            onClick={() => dispatch({ type: 'finale', choice: 'escape' })}
          >
            <span className="choice-body">
              <span className="choice-label">{t('finale.escape.title')}</span>
              <span className="choice-hint">{t('finale.escape.text')}</span>
            </span>
            <span className="choice-arrow">→</span>
          </button>
          <button
            type="button"
            className="choice finale-choice colony"
            disabled={!canStay}
            onClick={() => dispatch({ type: 'finale', choice: 'colony' })}
          >
            <span className="choice-body">
              <span className="choice-label">{t('finale.colony.title')}</span>
              <span className="choice-hint">
                {canStay ? t('finale.colony.text') : t('finale.colonyLocked')}
              </span>
            </span>
            <span className="choice-arrow">→</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function EndScreen() {
  const { state: s, dispatch } = useGame();
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const win = s.status === 'won';
  const ending = win ? s.ending : null;
  const score = runScore(s);
  const rank = runRank(score);
  const doctrine = s.doctrine ? t(`doctrine.${s.doctrine}`) : t('doctrine.none');
  const title = ending
    ? t(`ending.${ending}.title`)
    : win
      ? t('overlay.winTitle')
      : t('overlay.loseTitle');
  const text = ending
    ? t(`ending.${ending}.text`)
    : win
      ? t('overlay.winText')
      : t('overlay.loseText');
  const share = async () => {
    const text = t('overlay.shareText', {
      date: s.daily ?? new Date().toISOString().slice(0, 10),
      score,
      rank,
      sol: s.sol,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      /* clipboard unavailable — the run stays playable */
    }
  };
  return (
    <div className="scrim end-scrim">
      <div className={`modal end-card ${win ? 'win' : 'lose'}`}>
        <div className="end-glyph">
          <Icon name={win ? 'beacon' : 'core'} size={42} />
        </div>
        <div className="eyebrow">{win ? t('overlay.win') : t('overlay.lose')}</div>
        <h2 className="end-title">{title}</h2>
        <p className="ev-text">{text}</p>
        <div className="end-stats">
          <div>
            <span className="eyebrow">{t('overlay.sols')}</span>
            <b className="mono">{s.sol}</b>
          </div>
          <div>
            <span className="eyebrow">{t('overlay.colonists')}</span>
            <b className="mono">{s.population}</b>
          </div>
          <div>
            <span className="eyebrow">{t('overlay.structures')}</span>
            <b className="mono">{s.stats.built}</b>
          </div>
          <div>
            <span className="eyebrow">{t('overlay.breakthroughs')}</span>
            <b className="mono">{s.techs.length}</b>
          </div>
          <div>
            <span className="eyebrow">{t('overlay.directives')}</span>
            <b className="mono">
              {s.objectives.length}/{OBJECTIVES.length}
            </b>
          </div>
          <div>
            <span className="eyebrow">{t('overlay.score')}</span>
            <b className="mono">{score}</b>
          </div>
          <div>
            <span className="eyebrow">{t('overlay.rank')}</span>
            <b className="mono">{rank}</b>
          </div>
        </div>
        {ending && (
          <div className={`end-epilogue ${ending}`}>
            <span className="eyebrow">{t('ending.epilogue')}</span>
            <div className="end-epilogue-meta">
              <span>{t('ending.epilogueDoctrine', { doctrine })}</span>
              <span>{t('ending.epilogueScars', { n: s.scars.length })}</span>
              <span>{t('ending.epilogueSurvivors', { n: s.population })}</span>
            </div>
            <p className="end-aria-line">
              <b>ARIA</b> « {t(`ending.${ending}.aria`)} »
            </p>
          </div>
        )}
        <div className="end-actions">
          <button
            type="button"
            className="btn primary"
            onClick={() => dispatch({ type: 'restart' })}
          >
            {t('overlay.newExp')}
          </button>
          <button type="button" className="btn ghost" onClick={() => dispatch({ type: 'menu' })}>
            {t('overlay.mainMenu')}
          </button>
          <button type="button" className="btn ghost" onClick={() => void share()}>
            {copied ? t('overlay.copied') : t('overlay.share')}
          </button>
          <button type="button" className="btn ghost" onClick={() => setArchiveOpen(true)}>
            {t('overlay.archive')}
          </button>
        </div>
        <div className="ev-foot">{t('overlay.newPlanet')}</div>
      </div>
      {archiveOpen && <Archive onClose={() => setArchiveOpen(false)} />}
    </div>
  );
}
