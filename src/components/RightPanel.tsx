import { useMemo, useState, type CSSProperties } from 'react';
import {
  BUILDABLE,
  BUILDINGS,
  CAPS,
  CATEGORIES,
  RESOURCES,
  RESOURCE_MAP,
  TECHS,
  TECH_MAP,
  TERRAIN,
  fmt,
  levelOf,
} from '../game/data';
import { useGame } from '../game/store';
import { useI18n } from '../game/i18nProvider';
import type { BuildingDef, ResourceId, TechDef } from '../game/types';
import { Icon } from './Icon';
import { ColonyTab } from './ColonyTab';

type Tab = 'build' | 'colony' | 'tech' | 'data';

function CostChips({
  cost,
  have,
}: {
  cost: Partial<Record<ResourceId, number>>;
  have?: Record<ResourceId, number>;
}) {
  const { t, tr } = useI18n();
  const entries = Object.entries(cost) as [ResourceId, number][];
  if (!entries.length) return <span className="costs free">{t('right.free')}</span>;
  return (
    <span className="costs">
      {entries.map(([k, v]) => {
        const res = RESOURCE_MAP[k];
        const lack = have ? have[k] < v : false;
        return (
          <span key={k} className={`chip ${lack ? 'lack' : ''}`} title={tr(res.label)}>
            <i style={{ background: res.color }} />
            {fmt(v, 0)}
          </span>
        );
      })}
    </span>
  );
}

function BuildRow({ def }: { def: BuildingDef }) {
  const { state: s, dispatch } = useGame();
  const { t, tr } = useI18n();
  const locked = !!def.requiresTech && !s.techs.includes(def.requiresTech);
  const doctrineLocked = !!def.requiresDoctrine && s.doctrine !== def.requiresDoctrine;
  const requirement = def.requiresTech ? TECH_MAP[def.requiresTech] : undefined;
  const uniqueDone = !!def.unique && Object.values(s.tiles).some((t) => t.building === def.id);
  const affordable = Object.entries(def.cost).every(
    ([k, v]) => s.resources[k as ResourceId] >= (v ?? 0),
  );
  const terrainLabel = def.terrain ? def.terrain.map((id) => tr(TERRAIN[id].short)).join(' / ') : null;
  const disabled = locked || doctrineLocked || uniqueDone;
  const active = s.buildMode === def.id;

  return (
    <button
      type="button"
      className={`build-row ${active ? 'on' : ''} ${disabled ? 'locked' : ''} ${
        !affordable && !disabled ? 'poor' : ''
      }`}
      onClick={() => dispatch({ type: 'build-mode', id: active ? null : def.id })}
      disabled={disabled}
    >
      <span className="br-ico">
        <Icon name={def.id} size={19} />
      </span>
      <span className="br-main">
        <span className="br-name">
          {tr(def.name)}
          {active && <span className="br-live">{t('right.placement')}</span>}
        </span>
        <span className="br-meta">
          {def.power > 0
            ? `+${fmt(def.power)}⚡`
            : def.power < 0
              ? `−${fmt(-def.power)}⚡`
              : t('right.conduit')}
          {def.jobs > 0 &&
            ` · ${t(def.jobs > 1 ? 'right.jobMany' : 'right.jobOne', { n: def.jobs })}`}
          {terrainLabel && ` · ${terrainLabel}`}
        </span>
        <span className="br-desc">
          {locked
            ? t('right.researchReq', {
                name: requirement ? tr(requirement.name) : (def.requiresTech ?? ''),
              })
            : doctrineLocked
              ? t('right.doctrineReq', {
                  doctrine: t(`doctrine.${def.requiresDoctrine}`),
                })
              : uniqueDone
                ? t('right.already')
                : tr(def.desc)}
        </span>
      </span>
      <CostChips cost={def.cost} have={s.resources} />
    </button>
  );
}

function TechRow({ tech }: { tech: TechDef }) {
  const { state: s, dispatch } = useGame();
  const { t, tr } = useI18n();
  const done = s.techs.includes(tech.id);
  const reqs = tech.requires?.filter((r) => !s.techs.includes(r)) ?? [];
  const locked = reqs.length > 0;
  const affordable = s.resources.research >= tech.cost;

  return (
    <div className={`tech ${done ? 'done' : ''} ${locked ? 'locked' : ''}`}>
      <div className="tech-top">
        <span className="tech-branch">{tr(tech.branch)}</span>
        <span className={`tech-cost mono ${affordable || done ? '' : 'poor'}`}>
          {done ? t('right.acquiredUpper') : `${tech.cost} R&D`}
        </span>
      </div>
      <div className="tech-name">{tr(tech.name)}</div>
      <p className="tech-desc">{tr(tech.desc)}</p>
      <div className="tech-foot">
        {done ? (
          <span className="pill ok">{t('right.acquired')}</span>
        ) : locked ? (
          <span className="pill warn">
            {t('right.prereq', {
              list: reqs
                .map((r) => {
                  const found = TECHS.find((entry) => entry.id === r);
                  return found ? tr(found.name) : r;
                })
                .join(', '),
            })}
          </span>
        ) : (
          <button
            type="button"
            className="btn small"
            disabled={!affordable}
            onClick={() => dispatch({ type: 'research', id: tech.id })}
          >
            {affordable
              ? t('right.study')
              : t('right.missing', { n: Math.ceil(tech.cost - s.resources.research) })}
          </button>
        )}
      </div>
    </div>
  );
}

function DataTab() {
  const { state: s, dispatch } = useGame();
  const { t, tr } = useI18n();
  const [confirm, setConfirm] = useState(false);
  const buildings = Object.values(s.tiles).filter((tile) => tile.building);
  const upgraded = buildings.filter((tile) => levelOf(tile) > 1).length;
  const net = useMemo(
    () => RESOURCES.map((r) => ({ ...r, value: s.deltas[r.id] ?? 0 })),
    [s.deltas],
  );

  return (
    <div className="data-tab">
      <div className="data-block">
        <div className="eyebrow">{t('right.colony')}</div>
        <div className="kv">
          <span>{t('right.sol')}</span>
          <b className="mono">{s.sol}</b>
        </div>
        <div className="kv">
          <span>{t('right.structures')}</span>
          <b className="mono">{buildings.length}</b>
        </div>
        <div className="kv">
          <span>{t('right.upgrades')}</span>
          <b className="mono">{upgraded}</b>
        </div>
        <div className="kv">
          <span>{t('right.breakthroughs')}</span>
          <b className="mono">
            {s.techs.length}/{TECHS.length}
          </b>
        </div>
        <div className="kv">
          <span>{t('right.population')}</span>
          <b className="mono">
            {s.population} / {s.popCap}
          </b>
        </div>
        <div className="kv">
          <span>{t('right.morale')}</span>
          <b className="mono">{Math.round(s.morale)} %</b>
        </div>
        <div className="kv">
          <span>{t('right.energy')}</span>
          <b className="mono">
            {fmt(s.power.produced)} / {fmt(s.power.demand)}
          </b>
        </div>
        <div className="kv">
          <span>{t('right.eventsLived')}</span>
          <b className="mono">{s.stats.events}</b>
        </div>
      </div>

      <div className="data-block">
        <div className="eyebrow">{t('right.flux')}</div>
        {net.map((r) => (
          <div className="kv" key={r.id}>
            <span className="with-dot">
              <i style={{ background: r.color }} /> {tr(r.label)}
            </span>
            <b className={`mono ${r.value > 0.005 ? 'pos' : r.value < -0.005 ? 'neg' : ''}`}>
              {r.value >= 0 ? '+' : '−'}
              {fmt(Math.abs(r.value))}
            </b>
          </div>
        ))}
        <div className="kv muted">
          <span>{t('right.capacity')}</span>
          <b className="mono">{t('right.capacityValue', { n: CAPS.metal })}</b>
        </div>
      </div>

      <div className="data-block">
        <div className="eyebrow">{t('right.signal')}</div>
        <div className="beacon-track">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <i key={i} className={s.beaconProgress >= i ? 'on' : ''} />
          ))}
        </div>
        <p className="tiny">{t('right.beaconHelp')}</p>
      </div>

      <div className="data-block">
        <div className="eyebrow">{t('right.expedition')}</div>
        <button
          type="button"
          className={`btn danger ${confirm ? 'confirm' : ''}`}
          onClick={() => {
            if (!confirm) {
              setConfirm(true);
              return;
            }
            dispatch({ type: 'restart' });
            setConfirm(false);
          }}
        >
          {confirm ? t('right.confirmLoss') : t('right.newExpedition')}
        </button>
        <p className="tiny">{t('right.saveHelp')}</p>
      </div>
    </div>
  );
}

export function RightPanel() {
  const { state: s, dispatch } = useGame();
  const { t, tr } = useI18n();
  const [tab, setTab] = useState<Tab>('build');
  const buildDef = s.buildMode ? BUILDINGS[s.buildMode] : null;

  return (
    <aside className="panel right">
      {buildDef ? (
        <div className="banner">
          <div className="banner-text">
            <span className="eyebrow">{t('right.placementTitle')}</span>
            <strong>{tr(buildDef.name)}</strong>
            <span className="banner-hint">{t('right.bannerHint')}</span>
          </div>
          <button
            type="button"
            className="btn tiny"
            onClick={() => dispatch({ type: 'build-mode', id: null })}
          >
            {t('right.cancel')}
          </button>
        </div>
      ) : (
        <>
          {s.lastUndo && (
            <div className="undo-banner" role="status" title={t('undo.hint')}>
              <span>{t('undo.ready')}</span>
              <button
                type="button"
                className="btn tiny"
                onClick={() => dispatch({ type: 'undo' })}
              >
                {t('undo.action')}
              </button>
              <kbd>Ctrl/Cmd Z</kbd>
            </div>
          )}
          <div className="tabs">
          <button type="button" className={tab === 'build' ? 'active' : ''} onClick={() => setTab('build')}>
            {t('right.tabBuild')}
          </button>
          <button type="button" className={tab === 'colony' ? 'active' : ''} onClick={() => setTab('colony')}>
            {t('right.tabColony')}
            <span className="tab-dot">{s.crew.filter((member) => member.alive).length}/4</span>
          </button>
          <button type="button" className={tab === 'tech' ? 'active' : ''} onClick={() => setTab('tech')}>
            {t('right.tabTech')}
            <span className="tab-dot">
              {s.techs.length}/{TECHS.length}
            </span>
          </button>
          <button type="button" className={tab === 'data' ? 'active' : ''} onClick={() => setTab('data')}>
            {t('right.tabData')}
          </button>
          </div>
        </>
      )}

      <div className="panel-scroll">
        {tab === 'build' &&
          CATEGORIES.map((cat) => {
            const items = BUILDABLE.filter((b) => b.category === cat.id);
            if (!items.length) return null;
            return (
              <div className="build-group" key={cat.id}>
                <div className="group-h">
                  <span className="eyebrow">{tr(cat.label)}</span>
                  <i />
                </div>
                {items.map((b) => (
                  <BuildRow key={b.id} def={b} />
                ))}
              </div>
            );
          })}

        {tab === 'tech' && (
          <>
            <div className="research-head">
              <div>
                <span className="eyebrow">{t('right.sciData')}</span>
                <div className="research-pool mono">{Math.floor(s.resources.research)} R&D</div>
              </div>
              <span className="hint-mono">+{fmt(s.deltas.research ?? 0)}/{t('left.perCycle')}</span>
            </div>
            {TECHS.map((tech) => (
              <TechRow key={tech.id} tech={tech} />
            ))}
          </>
        )}

        {tab === 'colony' && <ColonyTab />}
        {tab === 'data' && <DataTab />}
      </div>
    </aside>
  );
}
