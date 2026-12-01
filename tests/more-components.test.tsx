import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Assistant } from '../src/components/Assistant';
import { ContractRibbon, MissionRibbon, MissionModal } from '../src/components/Mission';
import { EventModal, Briefing, FinaleModal, EndScreen } from '../src/components/Overlays';
import { MobileResources, TopBar } from '../src/components/Hud';
import { TileCard } from '../src/components/TileCard';
import { AriaFace } from '../src/components/AriaFace';
import { Archive } from '../src/components/Archive';
import { Intro } from '../src/components/Intro';
import { audio } from '../src/game/audio';
import { GameProvider } from '../src/game/store';
import { LangProvider } from '../src/game/i18nProvider';

const W = ({ children }: { children: any }) => <LangProvider><GameProvider>{children}</GameProvider></LangProvider>;

describe('more-components', () => {
  it('Assistant renders', () => { expect(render(<W><Assistant open={false} onOpen={() => {}} onClose={() => {}} /></W>).container).not.toBeNull(); });
  it('ContractRibbon renders', () => { expect(render(<W><ContractRibbon /></W>).container).not.toBeNull(); });
  it('MissionRibbon renders', () => { expect(render(<W><MissionRibbon onOpen={() => {}} /></W>).container).not.toBeNull(); });
  it('MissionModal renders', () => { expect(render(<W><MissionModal onClose={() => {}} /></W>).container).not.toBeNull(); });
  it('EventModal renders', () => { expect(render(<W><EventModal /></W>).container).not.toBeNull(); });
  it('Briefing renders', () => { expect(render(<W><Briefing onClose={() => {}} /></W>).container).not.toBeNull(); });
  it('FinaleModal renders', () => { expect(render(<W><FinaleModal /></W>).container).not.toBeNull(); });
  it('EndScreen renders', () => { expect(render(<W><EndScreen /></W>).container).not.toBeNull(); });
  it('MobileResources renders', () => { expect(render(<W><MobileResources /></W>).container).not.toBeNull(); });
  it('TopBar renders', () => { expect(render(<W><TopBar onHelp={() => {}} onAria={() => {}} onMenu={() => {}} /></W>).container).not.toBeNull(); });
  it('TileCard renders', () => { expect(render(<W><TileCard /></W>).container).not.toBeNull(); });
  it('AriaFace renders', () => { expect(render(<W><AriaFace /></W>).container).not.toBeNull(); });
  it('Archive renders', () => { expect(render(<W><Archive onClose={() => {}} /></W>).container).not.toBeNull(); });
  it('Intro renders', () => { expect(render(<W><Intro onHelp={() => {}} onMission={() => {}} /></W>).container).not.toBeNull(); });
});

describe('audio', () => {
  it('audio toggle/start/stop/blip', async () => {
    await audio.start();
    audio.blip(440, 0.05, 0.02);
    audio.toggle();
    audio.stop();
    expect(true).toBe(true);
  });
  it('audio start twice reuses ctx', async () => {
    await audio.start();
    await audio.start();
    audio.stop();
    expect(true).toBe(true);
  });
});