import {
  isCampaignFinal,
  missionDef,
  missionModifier,
  missionProgress,
  missionScar,
  missionUnlock,
  missionWindow,
  nextMissionId,
} from '../game/mission';
import { SCARS, UNLOCKS } from '../game/legacy';
import { contractClientKey, contractMetric, contractObjective } from '../game/contracts';
import { useGame } from '../game/store';
import { useI18n } from '../game/i18nProvider';
import type {
  MissionChoice,
  MissionCrisisChoice,
  MissionExtractionChoice,
  MissionStatus,
} from '../game/types';

const STATUS_KEYS: Record<MissionStatus, string> = {
  active: 'mission.statusActive',
  choice: 'mission.statusChoice',
  crisis: 'mission.statusCrisis',
  extract: 'mission.statusExtract',
  complete: 'mission.statusDone',
  failed: 'mission.statusFailed',
};

const CHOICES: { id: MissionChoice; titleKey: string; hintKey: string }[] = [
  { id: 'cargo', titleKey: 'mission.choice.cargo.title', hintKey: 'mission.choice.cargo.hint' },
  { id: 'signal', titleKey: 'mission.choice.signal.title', hintKey: 'mission.choice.signal.hint' },
];

const CRISIS_CHOICES: {
  id: MissionCrisisChoice;
  titleKey: string;
  hintKey: string;
}[] = [
  { id: 'secure', titleKey: 'mission.crisis.secure.title', hintKey: 'mission.crisis.secure.hint' },
  {
    id: 'attempt',
    titleKey: 'mission.crisis.attempt.title',
    hintKey: 'mission.crisis.attempt.hint',
  },
  {
    id: 'sacrifice',
    titleKey: 'mission.crisis.sacrifice.title',
    hintKey: 'mission.crisis.sacrifice.hint',
  },
];

const EXTRACTION_CHOICES: {
  id: MissionExtractionChoice;
  titleKey: string;
  hintKey: string;
}[] = [
  {
    id: 'leave',
    titleKey: 'mission.extraction.leave.title',
    hintKey: 'mission.extraction.leave.hint',
  },
  {
    id: 'stay',
    titleKey: 'mission.extraction.stay.title',
    hintKey: 'mission.extraction.stay.hint',
  },
];

/** Keep the contract economy in the main loop instead of hiding it in a tab. */
export function ContractRibbon() {
  const { state: s } = useGame();
  const { t, tr } = useI18n();
  const active = s.contracts.active;
  const offer = s.contracts.offers[0];
  const contract = active ?? offer;
  if (!contract) return null;

  const value = active ? contractMetric(s, active) : 0;
  const pct = active ? Math.max(0, Math.min(1, value / Math.max(1, active.target))) : 0;

  return (
    <div className={`contract-ribbon ${active ? 'active' : 'offer'}`}>
      <span className="cr-tag">{t('contract.title')}</span>
      <span className="cr-client">{t(contractClientKey(contract))}</span>
      <span className="cr-objective" title={contractObjective(contract, t, tr)}>
        {contractObjective(contract, t, tr)}
      </span>
      {active && (
        <span className="cr-progress">
          <span className="bar">
            <i
              style={{
                width: `${pct * 100}%`,
                background: pct >= 1 ? '#39ff9e' : 'var(--gold)',
              }}
            />
          </span>
          <span className="mono">
            {Math.floor(value)}/{active.target}
          </span>
        </span>
      )}
      <span className="cr-deadline mono">
        {active?.deadlineSol !== undefined
          ? t('contract.deadline', { sol: active.deadlineSol })
          : t('contract.window', { n: contract.window })}
      </span>
      {!active && <span className="cr-cta">{t('contract.offers', { n: s.contracts.offers.length })}</span>}
      {contract.daily && <span className="daily-chip">{t('contract.dailyTag')}</span>}
    </div>
  );
}

export function MissionRibbon({ onOpen }: { onOpen: () => void }) {
  const { state: s } = useGame();
  const { t } = useI18n();
  const mission = s.mission;
  const def = missionDef(s);
  const window = missionWindow(s);
  const progress = missionProgress(s);
  const current = progress.steps.find((step) => !step.done);

  const label = {
    active: t('mission.ribbon', {
      done: progress.done,
      total: progress.total,
      step: current ? t(current.titleKey) : t('mission.ribbonDone'),
    }),
    choice: t('mission.ribbonChoose'),
    crisis: t('mission.ribbonCrisis'),
    extract: t('mission.ribbonExtract'),
    complete: t('mission.ribbonDone'),
    failed: t('mission.ribbonFailed'),
  }[mission.status];

  const clock =
    mission.status === 'complete'
      ? '✓'
      : mission.status === 'failed'
        ? '×'
        : t('mission.solClock', {
            sol: Math.max(1, Math.min(s.sol - mission.startSol + 1, window)),
            max: window,
          });

  return (
    <button
      type="button"
      className={`mission-ribbon ${mission.status}`}
      onClick={onOpen}
      aria-label={`${t('mission.open')} — ${label}`}
    >
      <span className="mr-tag">{t(def.eyebrowKey)}</span>
      <span className="mr-title">{t(def.titleKey)}</span>
      <span className="mr-progress" aria-hidden="true">
        {progress.steps.map((step) => (
          <i
            key={step.id}
            className={step.done ? 'done' : current?.id === step.id ? 'now' : ''}
          />
        ))}
      </span>
      <span className="mr-step">{label}</span>
      {s.threat && (
        <span
          className={`mr-threat ${s.defense >= s.threat.defense ? 'ready' : 'risky'}`}
          title={t('threat.warning', {
            n: Math.max(0, s.threat.dueSol - s.sol),
            name: t(`threat.${s.threat.kind}`),
            defense: s.threat.defense,
          })}
        >
          {t('threat.short', {
            n: Math.max(0, s.threat.dueSol - s.sol),
            defense: s.threat.defense,
          })}
        </span>
      )}
      <span className="mr-clock mono">{clock}</span>
      <span className="mr-open">{t('mission.open')} →</span>
    </button>
  );
}

export function MissionModal({ onClose }: { onClose: () => void }) {
  const { state: s, dispatch } = useGame();
  const { t } = useI18n();
  const mission = s.mission;
  const def = missionDef(s);
  const window = missionWindow(s);
  const modifier = missionModifier(s);
  const progress = missionProgress(s);
  const current = progress.steps.find((step) => !step.done);
  const isCapsule = mission.status === 'choice';
  const isCrisis = mission.status === 'crisis';
  const isExtraction = mission.status === 'extract';
  const deciding = isCapsule || isCrisis || isExtraction;
  const chosen = CHOICES.find((choice) => choice.id === mission.choice);
  const crisisThreshold = def.crisis?.threshold ?? 0;
  const crisisReady = s.defense >= crisisThreshold;
  const unlockId = missionUnlock(s);
  const unlockDef = unlockId ? UNLOCKS[unlockId] : undefined;
  const scarId = missionScar(s);
  const scarDef = scarId ? SCARS[scarId] : undefined;
  const next = nextMissionId(mission.id);
  const canStartNext =
    Boolean(next) && (mission.status === 'complete' || mission.status === 'failed');
  const canStartOperation =
    (isCampaignFinal(mission.id) || mission.id === 'operation') &&
    (mission.status === 'complete' || mission.status === 'failed');

  const title = isCapsule
    ? t('mission.choice.title')
    : isCrisis
      ? t(def.crisis?.titleKey ?? 'mission.crisis.title')
      : isExtraction
        ? t('mission.extraction.title')
        : t(def.titleKey);

  const lead = isCapsule
    ? t('mission.choiceLead')
    : isCrisis
      ? t(def.crisis?.leadKey ?? 'mission.crisis.lead')
      : isExtraction
        ? t('mission.extraction.lead')
        : t(def.briefKey(s));

  return (
    <div className="scrim">
      <div
        className="modal mission-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mission-title"
        aria-describedby="mission-lead"
      >
        {!deciding && (
          <button
            type="button"
            className="tc-close"
            onClick={onClose}
            aria-label={t('mission.close')}
          >
            ×
          </button>
        )}

        <div className="eyebrow">
          {t(def.eyebrowKey)} · {t(STATUS_KEYS[mission.status])}
        </div>
        <h2 className="ev-title" id="mission-title">
          {title}
        </h2>
        <p className="ev-text" id="mission-lead">
          {lead}
        </p>

        {isCrisis && def.crisis && (
          <div className={`crisis-requirement ${crisisReady ? 'ready' : 'risky'}`}>
            <span>{t('mission.crisis.requirement', { n: crisisThreshold, current: s.defense })}</span>
            <b>{crisisReady ? t('mission.crisis.ready') : t('mission.crisis.notReady')}</b>
          </div>
        )}

        {deciding ? (
          <>
            <div className="ev-choices mission-choices">
              {isCapsule &&
                CHOICES.map(({ id, titleKey, hintKey }) => (
                  <button
                    key={id}
                    type="button"
                    className="choice"
                    onClick={() => dispatch({ type: 'mission-choice', choice: id })}
                  >
                    <span className="choice-body">
                      <span className="choice-label">{t(titleKey)}</span>
                      <span className="choice-hint">{t(hintKey)}</span>
                    </span>
                    <span className="choice-arrow">→</span>
                  </button>
                ))}
              {isCrisis &&
                CRISIS_CHOICES.map(({ id, titleKey, hintKey }) => (
                  <button
                    key={id}
                    type="button"
                    className="choice"
                    onClick={() => dispatch({ type: 'mission-crisis', choice: id })}
                  >
                    <span className="choice-body">
                      <span className="choice-label">{t(titleKey)}</span>
                      <span className="choice-hint">
                        {t(hintKey, { n: crisisThreshold, current: s.defense })}
                      </span>
                    </span>
                    <span className="choice-arrow">→</span>
                  </button>
                ))}
              {isExtraction &&
                EXTRACTION_CHOICES.map(({ id, titleKey, hintKey }) => (
                  <button
                    key={id}
                    type="button"
                    className="choice"
                    onClick={() => dispatch({ type: 'mission-extract', choice: id })}
                  >
                    <span className="choice-body">
                      <span className="choice-label">{t(titleKey)}</span>
                      <span className="choice-hint">{t(hintKey)}</span>
                    </span>
                    <span className="choice-arrow">→</span>
                  </button>
                ))}
            </div>
            <div className="ev-foot">
              {isCapsule
                ? t('mission.choice.foot')
                : isCrisis
                  ? t('mission.crisis.foot')
                  : t('mission.extraction.foot')}
            </div>
          </>
        ) : (
          <>
            <div className="mission-meta">
              <span>
                <em>{t('mission.deadlineTitle')}</em>
                <b>{t('mission.deadline', { n: window })}</b>
              </span>
              <span>
                <em>{t('mission.rewardTitle')}</em>
                <b>{t(def.rewardKey(s))}</b>
              </span>
            </div>

            {modifier && (
              <div className="mission-modifier">
                <span className="eyebrow">{t('mission.modifierTitle')}</span>
                <b>{t(modifier.nameKey)}</b>
                <span>{t(modifier.descKey)}</span>
              </div>
            )}

            {s.scars.length > 0 && (
              <div className="mission-scars">
                <span className="eyebrow">{t('mission.scarTitle')}</span>
                <div>
                  {s.scars.map((id) => (
                    <span key={id} className="scar-chip">
                      {t(SCARS[id]?.nameKey ?? 'mission.scarTitle')}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="eyebrow mission-steps-title">{t('mission.stepsTitle')}</div>
            <div className="mission-steps-list">
              {progress.steps.map((step) => (
                <div
                  key={step.id}
                  className={`mission-step ${step.done ? 'done' : ''} ${
                    !step.done && current?.id === step.id ? 'now' : ''
                  }`}
                >
                  <span className="obj-dot">{step.done ? '✓' : ''}</span>
                  <span className="obj-body">
                    <span className="obj-title">{t(step.titleKey)}</span>
                    <span className="obj-hint">{t(step.hintKey)}</span>
                  </span>
                </div>
              ))}
            </div>

            {mission.status === 'complete' && (
              <div className="mission-note good">
                {t(def.doneNoteKey)}
                {mission.extraction && (
                  <>
                    {' '}
                    ·{' '}
                    {t(
                      mission.extraction === 'leave'
                        ? 'mission.extraction.leaveShort'
                        : 'mission.extraction.stayShort',
                    )}
                  </>
                )}
                {chosen && (
                  <>
                    {' '}
                    ·{' '}
                    {t(chosen.titleKey)}
                  </>
                )}
              </div>
            )}
            {mission.status === 'failed' && (
              <div className="mission-note bad">
                {t(def.failedNoteKey)}
                {scarDef && (
                  <>
                    {' '}
                    · {t('mission.scarTitle')} : {t(scarDef.nameKey)}
                  </>
                )}
              </div>
            )}

            {mission.status === 'complete' && unlockDef && (
              <div className="mission-note good mission-unlock">
                <span className="eyebrow">{t('mission.unlockTitle')}</span>
                <b>{t(unlockDef.nameKey)}</b>
                <span>{t(unlockDef.descKey)}</span>
              </div>
            )}

            {canStartNext && next ? (
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  dispatch({ type: 'mission-start', id: next });
                  onClose();
                }}
              >
                {t('mission.next')}
              </button>
            ) : canStartOperation ? (
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  dispatch({ type: 'mission-operation' });
                  onClose();
                }}
              >
                {t(mission.id === 'operation' ? 'mission.operationNew' : 'mission.operation')}
              </button>
            ) : (
              <button type="button" className="btn primary" onClick={onClose}>
                {t('mission.close')}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
