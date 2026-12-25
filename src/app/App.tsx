import { lazy, Suspense, useEffect, useState } from 'react';
import { audio } from '../game/audio/AudioManager';
import { getLevel } from '../game/levels/levelRegistry';
import { haptics } from '../game/platform/haptics';
import { progress } from '../game/progression/ProgressManager';
import { useProgress } from '../hooks/useStores';
import { HomeScreen } from './screens/HomeScreen';
import { LevelSelectScreen } from './screens/LevelSelectScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { MusicToggle } from './components/MusicToggle';

// PixiJS lives in the game chunk; keep it out of the initial bundle.
const GameScreen = lazy(() => import('./screens/GameScreen').then((m) => ({ default: m.GameScreen })));

export type Route =
  | { name: 'home' }
  | { name: 'levels' }
  | { name: 'game'; levelId: string; run: number }
  | { name: 'settings'; from: Route };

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
    const onVis = () => (document.hidden ? audio.suspend() : audio.resume());
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const play = (levelId: string) => {
    if (!getLevel(levelId) || !progress.isUnlocked(levelId)) return;
    setRoute({ name: 'game', levelId, run: Date.now() });
  };

  return (
    <div className="app">
      <MusicToggle />
      {route.name === 'home' && (
        <HomeScreen onPlay={play} onLevels={() => setRoute({ name: 'levels' })} onSettings={() => setRoute({ name: 'settings', from: route })} />
      )}
      {route.name === 'levels' && <LevelSelectScreen onBack={() => setRoute({ name: 'home' })} onPlay={play} />}
      {route.name === 'settings' && <SettingsScreen onBack={() => setRoute(route.from)} />}
      {route.name === 'game' && (
        <Suspense fallback={<div className="screen" aria-busy="true" />}>
          <GameScreen
            key={`${route.levelId}:${route.run}`}
            levelId={route.levelId}
            onExit={() => setRoute({ name: 'levels' })}
            onPlay={play}
          />
        </Suspense>
      )}
    </div>
  );
}
