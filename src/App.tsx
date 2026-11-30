import { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { useGame } from './game/store';
import { audio } from './game/audio';
const Cosmos = lazy(() => import('./components/Cosmos').then(m => ({ default: m.Cosmos })));
const Board = lazy(() => import('./components/Board').then(m => ({ default: m.Board })));
const EventModal = lazy(() => import('./components/Overlays').then(m => ({ default: m.EventModal })));
const FinaleModal = lazy(() => import('./components/Overlays').then(m => ({ default: m.FinaleModal })));
const EndScreen = lazy(() => import('./components/Overlays').then(m => ({ default: m.EndScreen })));
const Briefing = lazy(() => import('./components/Overlays').then(m => ({ default: m.Briefing })));
const Assistant = lazy(() => import('./components/Assistant').then(m => ({ default: m.Assistant })));
import { MobileResources, TopBar } from './components/Hud';
import { LeftPanel } from './components/LeftPanel';
import { RightPanel } from './components/RightPanel';
import { TileCard } from './components/TileCard';
import { Toasts } from './components/Toasts';
import { ContractRibbon, MissionModal, MissionRibbon } from './components/Mission';
import { isCampaignFinal, isMissionDecision } from './game/mission';
import { storyChainOf } from './game/events';
import { Intro } from './components/Intro';
import { useI18n } from './game/i18nProvider';

const emitAriaBark = (text: string) => {
  window.dispatchEvent(new CustomEvent<string>('aetherfall:aria-bark', { detail: text }));
};

export default function App() {
  const { state: s, dispatch } = useGame();
  const { t } = useI18n();
  const [help, setHelp] = useState(false);
  const [aria, setAria] = useState(false);
  const [missionOpen, setMissionOpen] = useState(false);
  const lastStoryRef = useRef<string | null>(s.lastStory);

  // A few authored reactions from ARIA, never a running commentary. The refs
  // make each beat fire once per expedition, even if the player undoes an action.
  const barkRef = useRef({
    seed: -1,
    built: false,
    deficit: false,
    crewAlive: 0,
    missionStatus: s.mission.status,
  });

  useEffect(() => {
    if (barkRef.current.seed === s.seed) return;
    // Seed the ref with the loaded state so a reload does not replay old barks.
    barkRef.current = {
      seed: s.seed,
      built: s.stats.built > 0,
      deficit: s.power.produced + 0.05 < s.power.demand,
      crewAlive: s.crew.filter((member) => member.alive).length,
      missionStatus: s.mission.status,
    };
  }, [s.seed, s.crew, s.mission.status]);

  useEffect(() => {
    if (s.status !== 'playing' || barkRef.current.seed !== s.seed) return;
    const bark = barkRef.current;

    if (!bark.built && s.stats.built > 0) {
      bark.built = true;
      emitAriaBark(t('aria.bark.build'));
    }

    if (!bark.deficit && s.power.produced + 0.05 < s.power.demand) {
      bark.deficit = true;
      emitAriaBark(t('aria.bark.power'));
    }

    if (s.mission.status === 'crisis' && bark.missionStatus !== 'crisis') {
      emitAriaBark(t('aria.bark.crisis'));
    }

    const alive = s.crew.filter((member) => member.alive).length;
    if (alive < bark.crewAlive) {
      bark.crewAlive = alive;
      emitAriaBark(t('aria.bark.loss'));
    }

    if (s.mission.status === 'complete' && bark.missionStatus !== 'complete') {
      emitAriaBark(t('aria.bark.mission'));
    }

    bark.missionStatus = s.mission.status;
  }, [s, t]);

  useEffect(() => {
    if (!s.lastStory || s.lastStory === lastStoryRef.current) return;
    lastStoryRef.current = s.lastStory;
    const chain = storyChainOf(s.lastStory);
    if (chain) emitAriaBark(t(`story.aria.${chain}`));
  }, [s.lastStory, t]);

  const goMenu = () => {
    if (
      s.status === 'playing' &&
      !window.confirm(t('app.quit'))
    ) {
      return;
    }
    setAria(false);
    setHelp(false);
    dispatch({ type: 'menu' });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'z' &&
        s.lastUndo &&
        tag !== 'INPUT' &&
        tag !== 'TEXTAREA' &&
        !aria &&
        !missionOpen &&
        !isMissionDecision(s.mission.status)
      ) {
        e.preventDefault();
        dispatch({ type: 'undo' });
        return;
      }
      if (e.key === 'Escape') {
        if (isMissionDecision(s.mission.status)) return;
        if (missionOpen) setMissionOpen(false);
        else if (aria) setAria(false);
        else if (help) setHelp(false);
        else if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        else if (s.buildMode) dispatch({ type: 'build-mode', id: null });
        else if (s.selection) dispatch({ type: 'select', key: null });
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA' || aria) return;
      if (missionOpen || isMissionDecision(s.mission.status)) return;
      if (s.status !== 'playing') return;
      if (e.code === 'Space') {
        e.preventDefault();
        dispatch({ type: 'speed', value: s.speed === 0 ? 1 : 0 });
      }
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        dispatch({ type: 'speed', value: Number(e.key) });
      }
      if (e.key === 'p' || e.key === 'P') {
        dispatch({ type: 'speed', value: s.speed === 0 ? 1 : 0 });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    s.buildMode,
    s.selection,
    s.status,
    s.speed,
    s.lastUndo,
    s.mission.status,
    help,
    aria,
    missionOpen,
    dispatch,
  ]);

  useEffect(() => {
    if (s.status !== 'playing') setAria(false);
  }, [s.status]);

  // The end of the campaign and each operation should expose the next
  // expedition without forcing the player to hunt for the ribbon.
  useEffect(() => {
    if (
      s.status === 'playing' &&
      (isCampaignFinal(s.mission.id) || s.mission.id === 'operation') &&
      (s.mission.status === 'complete' || s.mission.status === 'failed')
    ) {
      setMissionOpen(true);
    }
  }, [s.mission.id, s.mission.status, s.status]);

  const builtRef = useRef(s.stats.built);
  useEffect(() => {
    if (s.stats.built > builtRef.current) audio.blip(700, 0.14, 0.045);
    builtRef.current = s.stats.built;
  }, [s.stats.built]);

  const techRef = useRef(s.techs.length);
  useEffect(() => {
    if (s.techs.length > techRef.current) audio.blip(880, 0.18, 0.04);
    techRef.current = s.techs.length;
  }, [s.techs.length]);

  const fallback = <div className="app-loading" aria-busy="true" />;
  return (
    <div className="app">
      <Suspense fallback={fallback}>
        <Cosmos />
      </Suspense>
      {s.status === 'intro' ? (
        <Intro onHelp={() => setHelp(true)} onMission={() => setMissionOpen(true)} />
      ) : (
        <>
          <TopBar onHelp={() => setHelp(true)} onAria={() => setAria(true)} onMenu={goMenu} />
          <MissionRibbon onOpen={() => setMissionOpen(true)} />
          <ContractRibbon />
          <div className="workspace">
            <LeftPanel />
            <section className="stage">
              <Suspense fallback={fallback}>
                <Board />
              </Suspense>
              <MobileResources />
              <TileCard />
            </section>
            <RightPanel />
          </div>
          <Suspense fallback={fallback}>
            <Assistant open={aria} onOpen={() => setAria(true)} onClose={() => setAria(false)} />
          </Suspense>
          <Toasts />
          {s.event && (
            <Suspense fallback={fallback}>
              <EventModal />
            </Suspense>
          )}
          <Suspense fallback={fallback}>
            <FinaleModal />
          </Suspense>
          {(s.status === 'won' || s.status === 'lost') && (
            <Suspense fallback={fallback}>
              <EndScreen />
            </Suspense>
          )}
        </>
      )}
      {help && (
        <Suspense fallback={fallback}>
          <Briefing onClose={() => setHelp(false)} />
        </Suspense>
      )}
      {(missionOpen || isMissionDecision(s.mission.status)) && (
        <MissionModal onClose={() => setMissionOpen(false)} />
      )}
      <div className="fx-scanlines" aria-hidden="true" />
    </div>
  );
}
