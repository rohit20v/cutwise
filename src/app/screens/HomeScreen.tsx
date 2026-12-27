import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { lowPower, subscribePower } from '../../game/platform/power';
import { levelInfo, levelLabel } from '../../game/levels/levelIndex';
import { progress } from '../../game/progression/ProgressManager';
import { useProgress } from '../../hooks/useStores';
import { audio } from '../../game/audio/AudioManager';
import { IconButton, Wordmark } from '../components/Common';
import { Icon } from '../components/Icon';
import { HeroPlank } from '../components/HeroPlank';
import { MetaBadge } from '../components/MetaBadge';

interface HomeProps {
  onPlay: (id: string) => void;
  onLevels: () => void;
  onSettings: () => void;
  onWorkshop: () => void;
  onModes: () => void;
  onBonus: () => void;
  onEditor: () => void;
}

/** Told once per session, and only when Auto battery saver (not the player's own choice) silenced the music. */
let saverNoted = false;

function SaverNote() {
  const { settings } = useProgress();
  const saving = useSyncExternalStore(subscribePower, lowPower);
  const [open, setOpen] = useState(false);
  const muted = saving && settings.batterySaver === 'auto' && settings.sound && !settings.musicMuted && settings.musicVolume > 0;
  useEffect(() => {
    if (!muted || saverNoted) return;
    saverNoted = true;
    setOpen(true);
    const t = window.setTimeout(() => setOpen(false), 10_000);
    return () => window.clearTimeout(t);
  }, [muted]);
  // The live region is always present so the text is announced when it appears.
  return (
    <div role="status" aria-live="polite" className="saver-note">
      {open && muted && (
        <>
          <span>Battery saver is on: music paused</span>
          <button type="button" aria-label="Dismiss battery saver note" onClick={() => setOpen(false)}>
            Dismiss
          </button>
        </>
      )}
    </div>
  );
}

const tap = (fn: () => void) => () => {
  audio.unlock();
  audio.play('button');
  fn();
};

export function HomeScreen({ onPlay, onLevels, onSettings, onWorkshop, onModes, onBonus, onEditor }: HomeProps) {
  const data = useProgress();
  const nextId = useMemo(() => progress.nextPlayable(), [data]);
  const next = levelInfo(nextId)!;
  // A side track with content the player has not opened yet.
  const fresh = useMemo(() => progress.newTracks()[0], [data]);
  const started = progress.completedCount() > 0;
  // The equipped title's name lives in the lazy titles module (it also checks the title is still unlocked).
  const titleId = data.meta.title;
  const [nameplate, setNameplate] = useState('');
  useEffect(() => {
    if (!titleId) return;
    let live = true;
    import('../../game/meta/titles')
      .then((m) => live && setNameplate(m.equippedTitleName(progress.meta)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [titleId]);

  return (
    <main className="screen home">
      <div className="home__top">
        <MetaBadge onOpen={onWorkshop} />
        <IconButton icon="settings" label="Settings" onClick={onSettings} />
      </div>

      <div className="home__hero">
        <h1 className="home__title">
          <Wordmark />
        </h1>
        {titleId && nameplate && <div className="home__nameplate">{nameplate}</div>}
        <div className="home__tagline">Cut smart. Waste less.</div>
        <HeroPlank />
        <SaverNote />
      </div>

      <div className="home__actions">
        <div className="home__stats tabular">
          <span>
            <strong>{progress.completedCount()}</strong> / {progress.levelCount} levels
          </span>
          <span>
            <strong>{progress.totalStars()}</strong> / {progress.levelCount * 3} stars
          </span>
        </div>
        <button
          className="btn btn-primary btn-block home__continue"
          onClick={() => {
            audio.unlock();
            audio.play('button');
            onPlay(nextId);
          }}
        >
          {started ? 'Continue' : 'Start'}
          <small>
            Level {levelLabel(nextId)} · {next.name}
          </small>
        </button>
        <button className={`btn btn-secondary btn-block ${fresh ? 'home__continue' : ''}`} onClick={tap(onLevels)}>
          All levels
          {fresh && (
            <span className="home__news">
              <span className="badge-new">New</span> {fresh === 'workshop' ? 'Workshop Rules' : 'Round Logs'} unlocked
            </span>
          )}
        </button>
        <nav className="home__more" aria-label="More ways to play">
          <button className="home__tile" onClick={tap(onModes)}>
            <Icon name="clipboard" />
            Commissions
          </button>
          <button className="home__tile" onClick={tap(onWorkshop)}>
            <Icon name="bag" />
            Workshop
          </button>
          <button className="home__tile" onClick={tap(onEditor)}>
            <Icon name="pencil" />
            Create
          </button>
          <button className="home__tile" style={{ gridColumn: '1 / -1' }} onClick={tap(onBonus)}>
            <Icon name="bolt" />
            Bonus · wheel, Happy Hour, boosters
          </button>
        </nav>
      </div>
    </main>
  );
}
