import { useMemo } from 'react';
import { readArchive } from '../game/archive';
import { EVENTS } from '../game/events';
import { LANDMARKS } from '../game/landmarks';
import { runRank } from '../game/score';
import { useI18n } from '../game/i18nProvider';
import { Icon } from './Icon';

export function Archive({ onClose }: { onClose: () => void }) {
  const { t, tr } = useI18n();
  const meta = useMemo(() => readArchive(), []);
  const events = meta.events
    .map((id) => EVENTS.find((event) => event.id === id))
    .filter((event): event is (typeof EVENTS)[number] => Boolean(event));
  const xeno = meta.xeno
    .map((id) => LANDMARKS[id])
    .filter((entry): entry is (typeof LANDMARKS)[string] => Boolean(entry));
  const rank = runRank(meta.bestScore);

  return (
    <div className="scrim archive-scrim">
      <div className="modal archive-card" role="dialog" aria-modal="true" aria-labelledby="archive-title">
        <button
          type="button"
          className="tc-close"
          onClick={onClose}
          aria-label={t('archive.close')}
        >
          ×
        </button>
        <div className="archive-head">
          <span className="archive-glyph">
            <Icon name="archive_vault" size={24} />
          </span>
          <div>
            <div className="eyebrow">{t('archive.open')}</div>
            <h2 id="archive-title" className="ev-title">
              {t('archive.title')}
            </h2>
            <p className="archive-sub">{t('archive.subtitle')}</p>
          </div>
        </div>

        <div className="archive-stats">
          <div>
            <span className="eyebrow">{t('archive.runs')}</span>
            <b className="mono">{meta.runs}</b>
          </div>
          <div>
            <span className="eyebrow">{t('archive.best')}</span>
            <b className="mono">
              {meta.bestScore} <em>{rank}</em>
            </b>
          </div>
          <div>
            <span className="eyebrow">{t('archive.endings')}</span>
            <b className="mono">{meta.endings.length}/2</b>
          </div>
        </div>

        <div className="archive-grid">
          <section className="archive-section">
            <h3>
              {t('archive.events')} <span className="mono">{events.length}</span>
            </h3>
            {events.length ? (
              <ul>
                {events.map((event) => (
                  <li key={event.id}>
                    <Icon name={event.icon} size={14} />
                    <span>{tr(event.title)}</span>
                    {event.chain && <small>{t(`story.chain.${event.chain.id}`)}</small>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="archive-empty">{t('archive.none')}</p>
            )}
          </section>

          <section className="archive-section">
            <h3>
              {t('archive.xeno')} <span className="mono">{xeno.length}</span>
            </h3>
            {xeno.length ? (
              <ul>
                {xeno.map((entry) => (
                  <li key={entry.id}>
                    <Icon name={entry.icon} size={14} />
                    <span>{tr(entry.name)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="archive-empty">{t('archive.none')}</p>
            )}
          </section>

          <section className="archive-section">
            <h3>{t('archive.endings')}</h3>
            <div className="archive-endings">
              {meta.endings.length ? (
                meta.endings.map((ending) => (
                  <span key={ending} className={`archive-ending ${ending}`}>
                    <Icon name={ending === 'colony' ? 'core' : 'beacon'} size={14} />
                    {t(`archive.ending.${ending}`)}
                  </span>
                ))
              ) : (
                <p className="archive-empty">{t('archive.none')}</p>
              )}
            </div>
          </section>

          <section className="archive-section">
            <h3>{t('archive.lost')}</h3>
            {meta.lost.length ? (
              <ul className="archive-lost">
                {meta.lost.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            ) : (
              <p className="archive-empty">{t('archive.empty')}</p>
            )}
          </section>
        </div>

        <button type="button" className="btn primary" onClick={onClose}>
          {t('archive.close')}
        </button>
      </div>
    </div>
  );
}
