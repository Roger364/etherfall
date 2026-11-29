import {
  BUILDINGS,
  MAX_LEVEL,
  RESOURCE_MAP,
  TERRAIN,
  levelOf,
  levelScale,
  signed,
  upgradeCost,
} from '../game/data';
import { networkInfo } from '../game/engine';
import { LANDMARKS } from '../game/landmarks';
import { useGame } from '../game/store';
import { useI18n } from '../game/i18nProvider';
import { Icon } from './Icon';

export function TileCard() {
  const { state: s, dispatch } = useGame();
  const { t, tr } = useI18n();
  const key = s.selection;
  const tile = key ? s.tiles[key] : null;
  if (!tile) return null;

  const terrain = TERRAIN[tile.terrain];
  const def = tile.building ? BUILDINGS[tile.building] : null;
  const site = !def && tile.landmark ? LANDMARKS[tile.landmark] : null;
  const eff = s.eff[tile.key] ?? 0;
  const net = def ? networkInfo(s, tile.key) : null;
  const level = levelOf(tile);
  const scale = levelScale(level);
  const rich = def?.terrain ? 1 + Math.max(0, tile.richness - 1) * 0.35 : 1;
  const nextCost = def && def.upgradable !== false && level < MAX_LEVEL ? upgradeCost(def, level) : null;
  const canUpgrade =
    !!nextCost &&
    Object.entries(nextCost).every(([k, v]) => s.resources[k as keyof typeof s.resources] >= (v ?? 0));
  const status = !def
    ? null
    : eff <= 0.02
      ? { label: t('tile.offline'), tone: 'bad' }
      : eff < 0.62
        ? { label: t('tile.undervolt'), tone: 'warn' }
        : { label: t('tile.operational'), tone: 'ok' };
  const coords = `${tile.q >= 0 ? '+' : ''}${tile.q} · ${tile.r >= 0 ? '+' : ''}${tile.r}`;
  const costLabel = nextCost
    ? Object.entries(nextCost)
        .map(([id, value]) => `${value} ${tr(RESOURCE_MAP[id as keyof typeof RESOURCE_MAP].label)}`)
        .join(' · ')
    : '';

  return (
    <div className="tilecard">
      <button
        type="button"
        className="tc-close"
        onClick={() => dispatch({ type: 'select', key: null })}
        aria-label={t('tile.close')}
      >
        ×
      </button>

      <div className="tc-head">
        {def ? (
          <span className="tc-ico">
            <Icon name={def.id} size={20} />
          </span>
        ) : (
          <span className="tc-swatch" style={{ background: terrain.glow }} />
        )}
        <div className="tc-head-main">
          <div className="eyebrow">
            {t('tile.sector', { coords, terrain: tr(terrain.name) })}
          </div>
          <div className="tc-title">{def ? tr(def.name) : tr(terrain.name)}</div>
        </div>
        <div className="tc-head-side">
          {def && <span className="pill lvl">{t('tile.level', { n: level })}</span>}
          {tile.richness > 0 && (
            <span className="pips">
              {[1, 2, 3].map((i) => (
                <i key={i} className={tile.richness >= i ? 'on' : ''} />
              ))}
            </span>
          )}
          {status && <span className={`pill ${status.tone}`}>{status.label}</span>}
        </div>
      </div>

      {!def && (
        <>
          <p className="tc-desc">{tr(terrain.desc)}</p>
          {site && (
            <div className={`site-card ${tile.landmarkUsed ? 'used' : ''}`}>
              <div className="site-head">
                <span className="site-ico">
                  <Icon name={site.icon} size={16} />
                </span>
                <div>
                  <div className="eyebrow">{t('site.title')}</div>
                  <div className="site-title">{tr(site.name)}</div>
                </div>
              </div>
              <p className="tc-desc">{tr(site.desc)}</p>
              {tile.landmarkUsed ? (
                <div className="tc-note site-done">
                  {tile.landmarkNote ? tr(tile.landmarkNote) : t('site.used')}
                </div>
              ) : (
                <>
                  <div className="site-choices">
                    {site.choices.map((choice, index) => (
                      <button
                        key={choice.label}
                        type="button"
                        className="choice"
                        onClick={() =>
                          dispatch({ type: 'site', key: tile.key, choice: index })
                        }
                      >
                        <span className="choice-body">
                          <span className="choice-label">{tr(choice.label)}</span>
                          <span className="choice-hint">{tr(choice.hint)}</span>
                        </span>
                        <span className="choice-arrow">→</span>
                      </button>
                    ))}
                  </div>
                  <p className="tiny">{t('site.hint')}</p>
                </>
              )}
            </div>
          )}
          <div className="tc-note">
            {terrain.resource
              ? t('tile.deposit', { x: tr(terrain.short) })
              : tile.terrain === 'rift'
                ? t('tile.rift')
                : t('tile.free')}
          </div>
        </>
      )}

      {def && (
        <>
          <p className="tc-desc">{tr(def.desc)}</p>
          <div className="tc-bottom">
            <div className="tc-stats">
              <span>
                <em>{t('tile.yield')}</em>
                <b className="mono">{Math.round(eff * 100)} %</b>
              </span>
              {net && (
                <span>
                  <em>{t('hud.network')}</em>
                  <b className={`mono ${net.connected ? 'pos' : 'neg'}`}>
                    {net.connected ? t('board.netConnected') : t('board.netOffline')}
                  </b>
                </span>
              )}
              {net && (
                <span>
                  <em>{t('tile.synergy')}</em>
                  <b className="mono">
                    {net.neighbors ? `+${Math.round(net.synergy * 100)} %` : '—'}
                  </b>
                </span>
              )}
              <span>
                <em>{t('tile.energy')}</em>
                <b className="mono">
                  {def.power === 0 ? t('tile.conduit') : signed(def.power > 0 ? def.power * scale : def.power)}
                </b>
              </span>
              <span>
                <em>{t('tile.jobs')}</em>
                <b className="mono">{def.jobs === 0 ? '—' : def.jobs}</b>
              </span>
              {def.input && eff > 0.02 && (
                <span>
                  <em>{tr(RESOURCE_MAP[def.input.resource].label)}</em>
                  <b className="mono neg">{signed(-def.input.rate * eff)}</b>
                </span>
              )}
              {def.output?.map((o) => (
                <span key={o.resource}>
                  <em>{tr(RESOURCE_MAP[o.resource].label)}</em>
                  <b className="mono pos">{eff > 0.02 ? signed(o.rate * eff * rich * scale) : '±0'}</b>
                </span>
              ))}
            </div>
            <div className="tc-actions">
              {def.upgradable !== false && level < MAX_LEVEL && (
                <>
                  <button
                    type="button"
                    className="btn tiny"
                    disabled={!canUpgrade}
                    onClick={() => dispatch({ type: 'upgrade', key: tile.key })}
                  >
                    {t('tile.upgrade', { n: level + 1 })}
                  </button>
                  <span className="tc-up-cost">{costLabel}</span>
                </>
              )}
              {def.upgradable !== false && level >= MAX_LEVEL && (
                <span className="pill ok">{t('tile.max')}</span>
              )}
              {tile.building !== 'core' && (
                <button
                  type="button"
                  className="btn tiny danger"
                  onClick={() => dispatch({ type: 'demolish', key: tile.key })}
                >
                  {t('tile.demolish')}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
