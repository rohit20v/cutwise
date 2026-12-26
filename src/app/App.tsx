import { lazy, Suspense, useEffect, useState } from 'react';
import { audio } from '../game/audio/AudioManager';
import { haptics } from '../game/platform/haptics';
import { progress } from '../game/progression/ProgressManager';
import { useProgress } from '../hooks/useStores';
import { HomeScreen } from './screens/HomeScreen';
import { LevelSelectScreen } from './screens/LevelSelectScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { MusicToggle } from './components/MusicToggle';
import { campaignStart, type GameStart } from './session';
import { applyTheme } from '../game/themes/themes';
import { itemById } from '../game/meta/catalog';
import { initAds } from '../game/ads/init';
import { refreshRentals } from '../game/meta/account';
import { AdBanner } from './components/ads/AdBanner';

const itemThemeId = (id: string): string => {
  const item = itemById(id);
  return item?.slot === 'theme' ? item.theme : 'workshop';
};

// The DEV-only test ad modal is never part of a production build.
const AdHost = import.meta.env.DEV ? lazy(() => import('./components/ads/TestAdModal').then((m) => ({ default: m.AdHost }))) : () => null;

// PixiJS lives in the game chunk; keep it out of the initial bundle.
const GameScreen = lazy(() => import('./screens/GameScreen').then((m) => ({ default: m.GameScreen })));

// Feature hubs are lazy too: they only load when opened.
const WorkshopScreen = lazy(() => import('./screens/WorkshopScreen').then((m) => ({ default: m.WorkshopScreen })));
const ModesScreen = lazy(() => import('./screens/ModesScreen').then((m) => ({ default: m.ModesScreen })));
const EditorScreen = lazy(() => import('./screens/EditorScreen').then((m) => ({ default: m.EditorScreen })));

export type Route =
  | { name: 'home' }
  | { name: 'levels' }
  | { name: 'game'; start: GameStart; run: number }
  | { name: 'settings'; from: Route }
  | { name: 'workshop' }
  | { name: 'modes' }
  | { name: 'editor' };

/** Navigation handed to feature screens. */
export interface Nav {
  home: () => void;
  /** Back to the level editor (after a playtest). */
  editor: () => void;
  /** Modes hub (after a mode run). */
  modes: () => void;
  /** Start any level with a session (modes, editor playtests). */
  startGame: (start: GameStart) => void;
}

export function App() {
  const [route, setRoute] = useState<Route>({ name: 'home' });
  const data = useProgress();

  // Apply settings to platform services.
  useEffect(() => {
    audio.setEnabled(data.settings.sound);
    haptics.enabled = data.settings.haptics;
  }, [data.settings.sound, data.settings.haptics]);

  useEffect(() => {
    audio.setVolumes({
      master: data.settings.masterVolume,
      sfx: data.settings.sfxVolume,
      saw: data.settings.sawVolume,
      ui: data.settings.uiVolume,
      music: data.settings.musicMuted ? 0 : data.settings.musicVolume,
    });
  }, [data.settings.masterVolume, data.settings.sfxVolume, data.settings.sawVolume, data.settings.uiVolume, data.settings.musicVolume, data.settings.musicMuted]);

  useEffect(() => audio.setMusicTrack(data.settings.musicTrack), [data.settings.musicTrack]);

  // Ads: pick the provider once; expire finished theme rentals on start.
  useEffect(() => {
    void initAds();
    refreshRentals();
  }, []);

  // Visual theme (shop item, slot 'theme').
  useEffect(() => applyTheme(itemThemeId(data.meta.equipped.theme)), [data.meta.equipped.theme]);

  // Browsers only allow audio after a user gesture. iOS only honours some gesture types
  // (touchend/click, not pointerdown), so listen to all of them; the handlers stay attached
  // so an 'interrupted'/suspended context is resumed on the next gesture too.
  useEffect(() => {
    const unlock = () => audio.unlock();
    const evs = ['pointerdown', 'touchend', 'click', 'keydown'] as const;
    for (const e of evs) window.addEventListener(e, unlock, { capture: true, passive: true });
    return () => {
      for (const e of evs) window.removeEventListener(e, unlock, { capture: true });
    };
  }, []);

  // Pause audio when the app is backgrounded; resume on return.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) audio.suspend();
      else {
        audio.resume();
        refreshRentals();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const startGame = (start: GameStart) => setRoute({ name: 'game', start, run: Date.now() });
  const play = (levelId: string) => {
    if (!progress.isUnlocked(levelId)) return;
    const start = campaignStart(levelId, { play, levels: () => setRoute({ name: 'levels' }) });
    if (start) startGame(start);
  };
  const nav: Nav = {
    home: () => setRoute({ name: 'home' }),
    editor: () => setRoute({ name: 'editor' }),
    modes: () => setRoute({ name: 'modes' }),
    startGame,
  };
  const fallback = <div className="screen" aria-busy="true" />;

  return (
    <div className="app">
      <MusicToggle />
      {/* Side banner: right gutter, menus and game only (never Settings, Workshop or the editor). */}
      {(route.name === 'home' || route.name === 'levels' || route.name === 'game') && <AdBanner slot="side" />}
      <Suspense fallback={null}>
        <AdHost />
      </Suspense>
      {route.name === 'home' && (
        <HomeScreen
          onPlay={play}
          onLevels={() => setRoute({ name: 'levels' })}
          onSettings={() => setRoute({ name: 'settings', from: route })}
          onWorkshop={() => setRoute({ name: 'workshop' })}
          onModes={() => setRoute({ name: 'modes' })}
          onEditor={() => setRoute({ name: 'editor' })}
        />
      )}
      {route.name === 'levels' && <LevelSelectScreen onBack={() => setRoute({ name: 'home' })} onPlay={play} />}
      {route.name === 'settings' && <SettingsScreen onBack={() => setRoute(route.from)} />}
      <Suspense fallback={fallback}>
        {route.name === 'game' && <GameScreen key={`${route.start.level.id}:${route.run}`} start={route.start} />}
        {route.name === 'workshop' && <WorkshopScreen nav={nav} />}
        {route.name === 'modes' && <ModesScreen nav={nav} />}
        {route.name === 'editor' && <EditorScreen nav={nav} />}
      </Suspense>
    </div>
  );
}
