import { RESOURCE_MAP, fmt } from '../game/data';
import {
  contractClientKey,
  contractDone,
  contractMetric,
  contractObjective,
} from '../game/contracts';
import { isCampaignFinal, missionDef } from '../game/mission';
import { SCARS, UNLOCKS } from '../game/legacy';
import { useGame } from '../game/store';
import { useI18n } from '../game/i18nProvider';
import type { Contract, ResourceId } from '../game/types';

function RewardChips({ reward }: { reward: Contract['reward'] }) {
  const { tr } = useI18n();
  return (
    <span className="reward-chips">
      {(Object.entries(reward) as [ResourceId, number][]).map(([id, amount]) => {
        const resource = RESOURCE_MAP[id];
        return (
          <span key={id} className="chip" title={tr(resource.label)}>
            <i style={{ background: resource.color }} />
            {fmt(amount, 0)}
          </span>
        );
      })}
    </span>
  );
}

function ContractCard({ contract, active }: { contract: Contract; active?: boolean }) {
  const { state: s, dispatch } = useGame();
  const { t, tr } = useI18n();
  const value = contractMetric(s, contract);
  const pct = Math.max(0, Math.min(1, value / Math.max(1, contract.target)));
  const complete = contractDone(s, contract);

  return (
    <div className={`contract-card ${active ? 'active' : ''} ${contract.daily ? 'daily' : ''}`}>
      <div className="contract-top">
        <span className="contract-client">{t(contractClientKey(contract))}</span>
        <span className="contract-deadline mono">
          {active && contract.deadlineSol !== undefined
            ? t('contract.deadline', { sol: contract.deadlineSol })
            : t('contract.window', { n: contract.window })}
        </span>
      </div>
      <div className="contract-objective">{contractObjective(contract, t, tr)}</div>
      <div className="contract-progress">
        <div className="bar">
          <i style={{ width: `${pct * 100}%`, background: complete ? '#39ff9e' : 'var(--cyan)' }} />
        </div>
        <span className="mono">
          {Math.floor(value)} / {contract.target}
        </span>
      </div>
      <div className="contract-foot">
        <RewardChips reward={contract.reward} />
        {active ? (
          <button type="button" className="btn tiny danger" onClick={() => dispatch({ type: 'contract-abandon' })}>
            {t('contract.abandon')}
          </button>
        ) : (
          <button type="button" className="btn tiny" onClick={() => dispatch({ type: 'contract-accept', id: contract.id })}>
            {t('contract.accept')}
          </button>
        )}
      </div>
      {contract.daily && <span className="daily-chip">{t('contract.dailyTag')}</span>}
    </div>
  );
}

export function ColonyTab() {
  const { state: s, dispatch } = useGame();
  const { t } = useI18n();
  const def = missionDef(s);
  const alive = s.crew.filter((member) => member.alive).length;
  const doctrineKey = s.doctrine ?? 'none';

  return (
    <div className="colony-tab">
      <div className="data-block">
        <div className="eyebrow">{t('doctrine.title')}</div>
        <div className={`doctrine-card ${doctrineKey}`}>
          <b>{t(`doctrine.${doctrineKey}`)}</b>
          <p>{t(`doctrine.${doctrineKey}.desc`)}</p>
        </div>
        <div className="campaign-line">
          <span>{t('campaign.chapter')}</span>
          <b>{t(def.titleKey)}</b>
        </div>
        {isCampaignFinal(s.mission.id) && s.mission.status === 'complete' && (
          <p className="tiny">{t('campaign.final')}</p>
        )}
      </div>

      {(s.unlocks.length > 0 || s.scars.length > 0) && (
        <div className="data-block">
          <div className="eyebrow">{t('legacy.title')}</div>
          {s.unlocks.length > 0 && (
            <>
              <div className="legacy-label">{t('legacy.unlocks')}</div>
              <div className="legacy-list">
                {s.unlocks.map((id) => {
                  const def = UNLOCKS[id];
                  if (!def) return null;
                  return (
                    <span key={id} className="legacy-chip unlock" title={t(def.descKey)}>
                      {t(def.nameKey)}
                    </span>
                  );
                })}
              </div>
            </>
          )}
          {s.scars.length > 0 && (
            <>
              <div className="legacy-label">{t('legacy.scars')}</div>
              <div className="legacy-list">
                {s.scars.map((id) => {
                  const def = SCARS[id];
                  if (!def) return null;
                  return (
                    <span key={id} className="legacy-chip scar" title={t(def.descKey)}>
                      {t(def.nameKey)}
                    </span>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      <div className="data-block">
        <div className="eyebrow">
          {t('crew.title')} <span className="tab-dot">{alive}/4</span>
        </div>
        <div className="crew-list">
          {s.crew.map((member) => (
            <div key={member.id} className={`crew-card ${member.alive ? '' : 'lost'}`}>
              <span className="crew-avatar">
                {member.name
                  .split(' ')
                  .map((part) => part[0])
                  .join('')}
              </span>
              <span className="crew-body">
                <span className="crew-name">{member.name}</span>
                <span className="crew-role">{t(`crew.${member.id}.role`)}</span>
                <span className="crew-trait">{t(`crew.${member.id}.trait`)}</span>
                {member.alive && (
                  <button
                    type="button"
                    className="btn tiny crew-order"
                    disabled={s.crewOrders[member.id] > 0}
                    title={t(`crew.order.${member.id}.hint`)}
                    onClick={() => dispatch({ type: 'crew-order', role: member.id })}
                  >
                    {s.crewOrders[member.id] > 0
                      ? t('crew.order.cooldown', { n: s.crewOrders[member.id] })
                      : t(`crew.order.${member.id}`)}
                  </button>
                )}
              </span>
              <span className="crew-state">{member.alive ? t('crew.alive') : t('crew.lost')}</span>
            </div>
          ))}
        </div>
        <p className="tiny">{t('crew.help')}</p>
      </div>

      <div className="data-block">
        <div className="eyebrow">
          {t('contract.title')}
          <span className="tab-dot">
            {t('contract.stats', {
              done: s.contracts.completed,
              failed: s.contracts.failed,
            })}
          </span>
        </div>

        {s.daily && (
          <div className={`daily-banner ${s.dailyResult ?? ''}`}>
            <span>{t('daily.run', { date: s.daily })}</span>
            {s.dailyResult === 'success' && <b>{t('daily.success')}</b>}
            {s.dailyResult === 'failed' && <b>{t('daily.failed')}</b>}
          </div>
        )}

        {s.contracts.active ? (
          <ContractCard contract={s.contracts.active} active />
        ) : s.contracts.offers.length ? (
          <div className="offer-list">
            {s.contracts.offers.map((contract) => (
              <ContractCard key={contract.id} contract={contract} />
            ))}
          </div>
        ) : (
          <p className="contracts-empty">{t('contract.empty')}</p>
        )}
      </div>
    </div>
  );
}
