import { useEffect, useState } from 'react';
import { audio } from '../game/audio/AudioManager';
import { getLevel } from '../game/levels/levelRegistry';
import { haptics } from '../game/platform/haptics';
import { progress } from '../game/progression/ProgressManager';
import { useProgress } from '../hooks/useStores';
import { SettingsSheet } from './components/SettingsSheet';
import { GameScreen } from './screens/GameScreen';
import { HomeScreen } from './screens/HomeScreen';
import { LevelSelectScreen } from './screens/LevelSelectScreen';

export type Route = { name: 'home' } | { name: 'levels' } | { name: 'game'; levelId: string; run: number };

export function App() {
  const [route, setRoute] = useState<Route>({ name: 'home' });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const data = useProgress();

  // Apply settings to platform services.
  useEffect(() => {
    audio.setEnabled(data.settings.sound);
    haptics.enabled = data.settings.haptics;
  }, [data.settings.sound, data.settings.haptics]);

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
      {route.name === 'home' && (
        <HomeScreen onPlay={play} onLevels={() => setRoute({ name: 'levels' })} onSettings={() => setSettingsOpen(true)} />
      )}
      {route.name === 'levels' && <LevelSelectScreen onBack={() => setRoute({ name: 'home' })} onPlay={play} />}
      {route.name === 'game' && (
        <GameScreen
          key={`${route.levelId}:${route.run}`}
          levelId={route.levelId}
          onExit={() => setRoute({ name: 'levels' })}
          onPlay={play}
        />
      )}
      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}
