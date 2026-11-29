import { useState, type CSSProperties } from 'react';
import { RESOURCES, fmt, isDay } from '../game/data';
import { useGame } from '../game/store';
import { audio } from '../game/audio';
import { useI18n } from '../game/i18nProvider';
import { Icon } from './Icon';
import { AriaFace } from './AriaFace';
import { LangSwitch } from './LangSwitch';

/** Compact always-visible readout for stacked (tablet/phone) layouts. */
export function MobileResources() {
  const { state: s } = useGame();
  const { t } = useI18n();
  const ration = s.power.demand > 0 ? s.power.produced / s.power.demand : 1;
  return (
    <div className="mobile-res" aria-label={t('hud.res')}>
      {RESOURCES.map((r) => (
        <span key={r.id} style={{ '--c': r.color } as CSSProperties}>
          <Icon name={r.icon} size={11} />
          <b className="mono">{fmt(s.resources[r.id], 0)}</b>
        </span>
      ))}
      <span
        className={`mob-power ${ration < 0.999 ? 'low' : ''}`}
        style={{ '--c': '#f9f002' } as CSSProperties}
        title={t('hud.power')}
      >
        <Icon name="power" size={11} />
        <b className="mono">
          {fmt(s.power.produced)}/{fmt(s.power.demand)}
        </b>
      </span>
    </div>
  );
}

export function TopBar({
  onHelp,
  onAria,
  onMenu,
}: {
  onHelp: () => void;
  onAria: () => void;
  onMenu: () => void;
}) {
  const { state: s, dispatch } = useGame();
  const { t } = useI18n();
  const [sound, setSound] = useState(audio.enabled);
  const day = isDay(s);
  const ratio = s.power.demand > 0 ? s.power.produced / s.power.demand : 1;
  const deficit = s.power.produced + 0.05 < s.power.demand;

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark">
          <Icon name="core" size={21} />
        </span>
        <span className="brand-text">
          <span className="brand-name">ÆTHERFALL</span>
          <span className="brand-sub">
            {t('hud.colony')} · {t(`difficulty.${s.difficulty}`)}
          </span>
        </span>
      </div>

      <div className="clock">
        <div className="clock-main">
          <span className="eyebrow">{t('hud.sol')}</span>
          <strong className="mono clock-sol">{String(s.sol).padStart(2, '0')}</strong>
        </div>
        <div className="cycle-strip" title={`${t('hud.sol')} ${s.sol} · ${s.cycle + 1}/12`}>
          {Array.from({ length: 12 }).map((_, i) => (
            <i
              key={i}
              className={`cyc ${i < 8 ? 'day' : 'night'} ${i === s.cycle ? 'now' : ''}`}
            />
          ))}
        </div>
        <div className={`clock-phase ${day ? 'day' : 'night'}`}>
          <span className="dot-live" />
          {day ? t('hud.day') : t('hud.night')}
        </div>
      </div>

      <div className="power-mini">
        <span className="pm-label">{t('hud.network')}</span>
        <div className="pm-row">
          <Icon name="power" size={13} />
          <span className="mono pm-prod">{fmt(s.power.produced)}</span>
          <span className="pm-sep">/</span>
          <span className={`mono pm-val ${deficit ? 'low' : ''}`}>{fmt(s.power.demand)}</span>
        </div>
        <div className="pm-bar">
          <i
            className={deficit ? 'low' : ''}
            style={{ width: `${Math.round(Math.min(1, ratio) * 100)}%` }}
          />
        </div>
      </div>

      <div className="controls">
        <LangSwitch compact />
        <div className="speed-group" role="group" aria-label={t('hud.speed')}>
          {[0, 1, 2, 3].map((v) => (
            <button
              key={v}
              type="button"
              className={`ctl ${s.speed === v ? 'active' : ''}`}
              onClick={() => dispatch({ type: 'speed', value: v })}
              title={v === 0 ? t('hud.pause') : t('hud.speedN', { n: v })}
            >
              {v === 0 ? <span className="pause-glyph" /> : `${v}×`}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`ctl icon ${sound ? 'active' : ''}`}
          title={t('hud.sound')}
          onClick={() => {
            const next = audio.toggle();
            setSound(next);
            // Muting the game also cuts ARIA's current line; her own switch
            // remains the place to turn her voice off for good.
            if (!next) window.dispatchEvent(new CustomEvent('aetherfall:sound-mute'));
          }}
        >
          <Icon name={sound ? 'sound' : 'mute'} size={16} />
        </button>
        <button
          type="button"
          className="ctl icon aria-ctl"
          title={t('hud.ariaTitle')}
          aria-label={t('hud.ariaOpen')}
          onClick={onAria}
        >
          <AriaFace size={22} state="idle" />
        </button>
        <button type="button" className="ctl icon help" title={t('hud.briefing')} onClick={onHelp}>
          ?
        </button>
        <button
          type="button"
          className="ctl icon menu"
          title={t('hud.menu')}
          aria-label={t('hud.menu')}
          onClick={onMenu}
        >
          <Icon name="menu" size={15} />
        </button>
      </div>
    </header>
  );
}
