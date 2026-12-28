import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { audio } from '../game/audio/AudioManager';
import { haptics } from '../game/platform/haptics';
import { lowPower, setBatterySaver, startPowerDetection, subscribePower } from '../game/platform/power';
import { trackOf } from '../game/levels/levelIndex';
import { loadedLevels, loadLevels, preloadLevels, type LevelData } from '../game/levels/loadLevels';
import { progress } from '../game/progression/ProgressManager';
import { useProgress } from '../hooks/useStores';
import { prefersReducedMotion } from '../hooks/motion';
import { HomeScreen } from './screens/HomeScreen';
import { LevelSelectScreen } from './screens/LevelSelectScreen';
import { LoadBoundary } from './components/LoadBoundary';
import { MusicToggle } from './components/MusicToggle';
import type { TrackId } from '../game/meta/rank';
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
const BonusScreen = lazy(() => import('./screens/BonusScreen').then((m) => ({ default: m.BonusScreen })));
const EditorScreen = lazy(() => import('./screens/EditorScreen').then((m) => ({ default: m.EditorScreen })));
// Settings is only reached by a tap; keep it out of the first load.
const SettingsScreen = lazy(() => import('./screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen })));

export type Route =
  | { name: 'home' }
  /** `track`: open Level select on this track (default: Campaign). */
  | { name: 'levels'; track?: TrackId }
  | { name: 'game'; start: GameStart; run: number }
  | { name: 'settings'; from: Route }
  | { name: 'workshop' }
  | { name: 'modes' }
  | { name: 'bonus' }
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

/** How deep a route sits: home < hubs < game. Decides the slide direction of a route change. */
const depth = (r: Route): number => (r.name === 'home' ? 0 : r.name === 'game' ? 2 : 1);

/** Moves focus to the new screen's heading once it is rendered (lazy screens arrive later). */
function focusHeading() {
  const root = document.querySelector('.app');
  if (!root) return;
  const focus = () => {
    const h1 = root.querySelector<HTMLElement>('h1');
    if (!h1) return false;
    h1.tabIndex = -1;
    h1.focus({ preventScroll: true });
    return true;
  };
  if (focus()) return;
  const watch = new MutationObserver(() => focus() && watch.disconnect());
  watch.observe(root, { childList: true, subtree: true });
  window.setTimeout(() => watch.disconnect(), 3000);
}

export function App() {
  const [route, setRoute] = useState<Route>({ name: 'home' });
  /** A level was tapped before the lazy level chunk arrived: busy, or the fetch failed. */
  const [levelsLoad, setLevelsLoad] = useState<'loading' | 'failed' | null>(null);
  const current = useRef(route);
  const latest = useRef<ViewTransition | null>(null);
  current.current = route;

  // Route changes slide/fade via the View Transitions API where it exists (and motion is allowed).
  // The new route renders synchronously, so a still-loading lazy screen shows its placeholder instead of
  // freezing the old screen inside the transition.
  const navigate = useCallback((to: Route) => {
    const from = current.current;
    if (!document.startViewTransition || prefersReducedMotion() || document.hidden || to.name === from.name) return setRoute(to);
    const html = document.documentElement;
    html.dataset.vt = depth(to) > depth(from) ? 'forward' : depth(to) < depth(from) ? 'back' : 'fade';
    const t = document.startViewTransition(() => flushSync(() => setRoute(to)));
    latest.current = t;
    const done = () => latest.current === t && delete html.dataset.vt; // a newer transition owns the flag
    t.finished.then(done, done);
  }, []);

  // A new screen takes focus at its heading, so keyboard and screen-reader users land at its start.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else focusHeading();
  }, [route.name]);
  const data = useProgress();
  const saving = useSyncExternalStore(subscribePower, lowPower);
  useEffect(startPowerDetection, []);
  // Settings → Motion: CSS matches :root[data-motion='reduce'] like the system media query.
  useLayoutEffect(() => {
    const html = document.documentElement;
    if (data.settings.motion === 'reduce') html.dataset.motion = 'reduce';
    else delete html.dataset.motion;
  }, [data.settings.motion]);
  useEffect(() => setBatterySaver(data.settings.batterySaver), [data.settings.batterySaver]);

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
      // Battery saver pauses the music loop (effects stay).
      music: data.settings.musicMuted || saving ? 0 : data.settings.musicVolume,
    });
  }, [data.settings.masterVolume, data.settings.sfxVolume, data.settings.sawVolume, data.settings.uiVolume, data.settings.musicVolume, data.settings.musicMuted, saving]);

  useEffect(() => audio.setMusicTrack(data.settings.musicTrack), [data.settings.musicTrack]);

  // Build the music loop in a worker right after first paint, so it plays the instant the first tap
  // unlocks audio (browsers forbid sound before a gesture). Skipped when music is off or saving power.
  const musicOn = data.settings.sound && !data.settings.musicMuted && data.settings.musicVolume > 0 && !saving;
  useEffect(() => {
    if (!musicOn) return;
    const id = window.setTimeout(() => audio.prewarmMusic(), 0);
    return () => window.clearTimeout(id);
  }, [musicOn, data.settings.musicTrack]);

  // Ads: pick the provider once; expire finished theme rentals on start.
  useEffect(() => {
    void initAds();
    refreshRentals();
  }, []);

  // Full level data (geometry, solutions) is its own chunk: fetched once the first screen is up and idle.
  useEffect(preloadLevels, []);

  // Visual theme (shop item, slot 'theme'). Layout effect: applied before React's first paint.
  useLayoutEffect(() => applyTheme(itemThemeId(data.meta.equipped.theme)), [data.meta.equipped.theme]);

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

  useEffect(() => {
    if (levelsLoad !== 'failed') return;
    const t = window.setTimeout(() => setLevelsLoad(null), 6000);
    return () => window.clearTimeout(t);
  }, [levelsLoad]);

  const startGame = (start: GameStart) => navigate({ name: 'game', start, run: Date.now() });
  const play = (levelId: string) => {
    if (!progress.isUnlocked(levelId)) return;
    // Leaving a level lands on its own track.
    const track = trackOf(levelId);
    const go = ({ getLevel }: LevelData) => {
      const level = getLevel(levelId);
      if (level) startGame(campaignStart(level, { play, levels: () => navigate({ name: 'levels', track }) }));
    };
    // The level data is preloaded when idle, so this is normally synchronous.
    const ready = loadedLevels();
    if (ready) return go(ready);
    if (levelsLoad === 'loading') return;
    setLevelsLoad('loading');
    // A failed fetch resets the cached promise (loadLevels.ts), so tapping again retries.
    loadLevels().then(
      (data) => {
        setLevelsLoad(null);
        go(data);
      },
      () => setLevelsLoad('failed'),
    );
  };
  const nav: Nav = {
    home: () => navigate({ name: 'home' }),
    editor: () => navigate({ name: 'editor' }),
    modes: () => navigate({ name: 'modes' }),
    startGame,
  };
  const fallback = <div className="screen" aria-busy="true" />;

  return (
    <div className="app" aria-busy={levelsLoad === 'loading' || undefined}>
      <div className="sr-only" role="status">
        {levelsLoad === 'loading' ? 'Loading levels…' : levelsLoad === 'failed' ? 'Couldn’t load levels — check your connection and try again' : ''}
      </div>
      {levelsLoad && (
        <div className={`toast toast--fixed ${levelsLoad === 'failed' ? 'toast--warn' : ''}`} aria-hidden="true">
          {levelsLoad === 'loading' ? 'Loading levels…' : 'Couldn’t load levels — check your connection and try again'}
        </div>
      )}
      <MusicToggle />
      {/* Side banner: right gutter, menus and game only (never Settings, Workshop or the editor). */}
      {(route.name === 'home' || route.name === 'levels' || route.name === 'game') && <AdBanner slot="side" />}
      <Suspense fallback={null}>
        <AdHost />
      </Suspense>
      {route.name === 'home' && (
        <HomeScreen
          onPlay={play}
          onLevels={() => navigate({ name: 'levels' })}
          onSettings={() => navigate({ name: 'settings', from: route })}
          onWorkshop={() => navigate({ name: 'workshop' })}
          onModes={() => navigate({ name: 'modes' })}
          onBonus={() => navigate({ name: 'bonus' })}
          onEditor={() => navigate({ name: 'editor' })}
        />
      )}
      {route.name === 'levels' && <LevelSelectScreen initialTrack={route.track} onBack={() => navigate({ name: 'home' })} onPlay={play} />}
      <LoadBoundary key={route.name} onHome={nav.home}>
        <Suspense fallback={fallback}>
          {route.name === 'settings' && <SettingsScreen onBack={() => navigate(route.from)} />}
          {route.name === 'game' && <GameScreen key={`${route.start.level.id}:${route.run}`} start={route.start} onTrack={(track) => navigate({ name: 'levels', track })} />}
          {route.name === 'workshop' && <WorkshopScreen nav={nav} />}
          {route.name === 'modes' && <ModesScreen nav={nav} />}
          {route.name === 'bonus' && <BonusScreen nav={nav} />}
          {route.name === 'editor' && <EditorScreen nav={nav} />}
        </Suspense>
      </LoadBoundary>
    </div>
  );
}
