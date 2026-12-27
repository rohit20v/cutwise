import { useEffect, useMemo, useState } from 'react';
import { getLevel, levelLabel } from '../../game/levels/levelRegistry';
import { progress } from '../../game/progression/ProgressManager';
import { useProgress } from '../../hooks/useStores';
import { audio } from '../../game/audio/AudioManager';
import { IconButton, Wordmark } from '../components/Common';
import { Icon } from '../components/Icon';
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

const tap = (fn: () => void) => () => {
  audio.unlock();
  audio.play('button');
  fn();
};

export function HomeScreen({ onPlay, onLevels, onSettings, onWorkshop, onModes, onBonus, onEditor }: HomeProps) {
  const data = useProgress();
  const nextId = useMemo(() => progress.nextPlayable(), [data]);
  const next = getLevel(nextId)!;
  // A side track with content the player has not opened yet.
  const fresh = useMemo(() => progress.newTracks()[0], [data]);
  const started = progress.completedCount() > 0;
  // The oak texture lives in a lazy chunk; the plain oak colour shows until it is ready.
  const [wood, setWood] = useState('');
  useEffect(() => {
    let live = true;
    import('../../game/rendering/woodTextures')
      .then((m) => live && setWood(m.generateWoodCanvas('oak', 512, 48).toDataURL('image/jpeg', 0.85)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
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
  const plankStyle = { backgroundColor: 'var(--oak)', ...(wood && { backgroundImage: `url(${wood})` }) };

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
        <div className="home__plank" aria-hidden="true">
          <div className="home__plank-piece home__plank-piece--a" style={plankStyle} />
          <div className="home__plank-piece home__plank-piece--b" style={plankStyle} />
        </div>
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
