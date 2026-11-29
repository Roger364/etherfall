import { useEffect, useRef, type CSSProperties } from 'react';
import { OBJECTIVES, RESOURCES, fmt, signed } from '../game/data';
import { useGame } from '../game/store';
import { useI18n } from '../game/i18nProvider';
import { Icon } from './Icon';

function Metre({
  label,
  value,
  max,
  tone,
  right,
}: {
  label: string;
  value: number;
  max: number;
  tone: string;
  right: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div className="metre">
      <div className="metre-top">
        <span className="metre-label">{label}</span>
        <span className="metre-right mono">{right}</span>
      </div>
      <div className="bar">
        <i style={{ width: `${pct * 100}%`, background: tone }} />
      </div>
    </div>
  );
}

export function LeftPanel() {
  const { state: s } = useGame();
  const { t, tr } = useI18n();
  const pending = OBJECTIVES.find((o) => !s.objectives.includes(o.id));
  const moraleTone = s.morale >= 60 ? '#5ce1d6' : s.morale >= 35 ? '#ffc46b' : '#ff5e78';
  const activeRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Keep the active directive visible by scrolling *only* the list. On phones the
  // panel is far down the page, so scrollIntoView would drag the whole window.
  useEffect(() => {
    const list = listRef.current;
    const el = activeRef.current;
    if (!list || !el) return;
    const listRect = list.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    if (elRect.top < listRect.top || elRect.bottom > listRect.bottom) {
      list.scrollTop += elRect.top - listRect.top - 6;
    }
  }, [pending?.id]);

  return (
    <aside className="panel left">
      <section className="block">
        <div className="panel-h">
          <span className="eyebrow">{t('left.resources')}</span>
          <span className="hint-mono">{t('left.perCycle')}</span>
        </div>
        <div className="res-list">
          {RESOURCES.map((r) => {
            const d = s.deltas[r.id] ?? 0;
            return (
              <div key={r.id} className="res" style={{ '--c': r.color } as CSSProperties}>
                <span className="res-ico">
                  <Icon name={r.icon} size={14} />
                </span>
                <span className="res-label">{tr(r.label)}</span>
                <span className={`res-delta ${d > 0.005 ? 'up' : d < -0.005 ? 'down' : ''}`}>
                  {signed(d)}
                </span>
                <span className="res-val mono">{fmt(s.resources[r.id], r.id === 'research' ? 0 : 1)}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="block">
        <div className="panel-h">
          <span className="eyebrow">{t('left.colony')}</span>
          <span className="hint-mono">
            {s.offline > 0 ? t('left.offline', { n: s.offline }) : t('left.stable')}
          </span>
        </div>
        <Metre
          label={t('left.population')}
          value={s.population}
          max={Math.max(1, s.popCap)}
          tone="#5ce1d6"
          right={`${s.population} / ${s.popCap}`}
        />
        <Metre
          label={t('left.morale')}
          value={s.morale}
          max={100}
          tone={moraleTone}
          right={`${Math.round(s.morale)} %`}
        />
        <Metre
          label={t('left.jobs')}
          value={s.jobs.filled}
          max={Math.max(1, s.jobs.total)}
          tone="#a9bdd4"
          right={`${s.jobs.filled} / ${s.jobs.total}`}
        />
        <div className="mini-stats">
          <div className="mini">
            <Icon name="defense" size={14} />
            <span className="mono">{s.defense}</span>
            <em>{t('left.defense')}</em>
          </div>
          <div className="mini">
            <Icon name="power" size={14} />
            <span className="mono">{Math.round(s.power.load * 100)} %</span>
            <em>{t('left.load')}</em>
          </div>
          <div className="mini">
            <Icon name="population" size={14} />
            <span className="mono">{Math.round(s.growth * 100)} %</span>
            <em>{t('left.growth')}</em>
          </div>
        </div>
        {s.hunger > 0 && <div className="alert">{t('left.hunger')}</div>}
      </section>

      <section className="block objectives-block">
        <div className="panel-h">
          <span className="eyebrow">{t('left.directives')}</span>
          <span className="hint-mono">
            {s.objectives.length}/{OBJECTIVES.length}
          </span>
        </div>
        <div className="objectives" ref={listRef}>
          {OBJECTIVES.map((o) => {
            const done = s.objectives.includes(o.id);
            const next = !!pending && pending.id === o.id;
            return (
              <div
                key={o.id}
                ref={next ? activeRef : undefined}
                className={`obj ${done ? 'done' : ''} ${next ? 'next' : ''}`}
              >
                <span className="obj-dot">{done ? '✓' : next ? '›' : ''}</span>
                <span className="obj-body">
                  <span className="obj-title">{tr(o.title)}</span>
                  {next && <span className="obj-hint">{tr(o.hint)}</span>}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="block log-block">
        <div className="panel-h">
          <span className="eyebrow">{t('left.log')}</span>
          <span className="hint-mono">{t('left.sol', { n: s.sol })}</span>
        </div>
        <div className="log">
          {[...s.log]
            .slice(-40)
            .reverse()
            .map((l) => (
              <div key={l.id} className={`log-line ${l.kind}`}>
                <span className="log-sol mono">{String(l.sol).padStart(2, '0')}</span>
                <span>{l.text}</span>
              </div>
            ))}
        </div>
      </section>
    </aside>
  );
}
